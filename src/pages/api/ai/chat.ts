import type { APIRoute } from 'astro';
import { aiChatRateLimit } from '../../../lib/ratelimit';
import { GoogleGenAI } from '@google/genai';
import { supabase } from '../../../db/supabase';
import { underwriterAnalysisSchema } from '../../../lib/ai-schema';
import { zodToJsonSchema } from 'zod-to-json-schema';

// POST /api/ai/chat - Chat dengan Gemini 2.5 Flash menggunakan SDK
export const POST: APIRoute = async (context) => {
   // Apply strict rate limit: 10 requests per minute per IP
   const rateLimitError = aiChatRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   try {
      const body = await context.request.json();
      const { underwriterIds, sector, analysisType, turnstileToken } = body;

      // Verify Turnstile token if secret key is configured
      const turnstileSecretKey = import.meta.env.TURNSTILE_SECRET_KEY;
      if (turnstileSecretKey) {
         if (!turnstileToken || typeof turnstileToken !== 'string' || turnstileToken.trim() === '') {
            return new Response(JSON.stringify({ error: 'Verifikasi keamanan gagal. Silakan refresh halaman dan coba lagi.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
         }

         // Verify token with Cloudflare Turnstile API
         const verifyResponse = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
            method: 'POST',
            headers: {
               'Content-Type': 'application/json',
            },
            body: JSON.stringify({
               secret: turnstileSecretKey,
               response: turnstileToken,
               remoteip: context.request.headers.get('cf-connecting-ip') || context.request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || context.clientAddress,
            }),
         });

         const verifyData = await verifyResponse.json();

         if (!verifyData.success) {
            return new Response(JSON.stringify({ error: 'Verifikasi keamanan gagal. Silakan refresh halaman dan coba lagi.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
         }
      }

      // Validate input
      if (!underwriterIds || !Array.isArray(underwriterIds) || underwriterIds.length === 0) {
         return new Response(JSON.stringify({ error: 'Pilih minimal satu underwriter' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
      }

      if (!analysisType || typeof analysisType !== 'string') {
         return new Response(JSON.stringify({ error: 'Jenis analisis harus dipilih' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
      }

      // Fetch underwriter data from database
      const { data: underwriters, error: underwritersError } = await supabase.from('underwriters').select('id, name').in('id', underwriterIds);

      if (underwritersError || !underwriters || underwriters.length === 0) {
         return new Response(JSON.stringify({ error: 'Underwriter tidak ditemukan' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
      }

      // First, get IPO IDs from ipo_underwriters junction table
      const { data: ipoUnderwriters, error: junctionError } = await supabase.from('ipo_underwriters').select('ipo_listing_id').in('underwriter_id', underwriterIds);

      if (junctionError) {
         console.error('Error fetching IPO underwriters:', junctionError);
         return new Response(JSON.stringify({ error: 'Gagal mengambil data IPO' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
      }

      const ipoIds = [...new Set((ipoUnderwriters || []).map((item: any) => item.ipo_listing_id))];

      if (ipoIds.length === 0) {
         return new Response(
            JSON.stringify({
               success: true,
               answer: 'Tidak ada data IPO untuk underwriter yang dipilih.',
            }),
            {
               status: 200,
               headers: { 'Content-Type': 'application/json' },
            }
         );
      }

      // Build query for IPO listings
      let query = supabase
         .from('ipo_listings')
         .select(
            `
        id,
        ticker_symbol,
        company_name,
        ipo_date,
        ipo_price,
        general_sector,
        specific_sector,
        ipo_underwriters:ipo_underwriters (
          underwriter:underwriters (
            id,
            name
          )
        ),
        ipo_performance_metrics:ipo_performance_metrics (
          metric_name,
          metric_value,
          period_days
        )
      `
         )
         .in('id', ipoIds);

      // Filter by sector if provided
      if (sector && sector !== 'all') {
         query = query.or(`general_sector.eq.${sector},specific_sector.eq.${sector}`);
      }

      const { data: ipoListings, error: ipoError } = await query;

      if (ipoError) {
         console.error('Error fetching IPO listings:', ipoError);
         return new Response(JSON.stringify({ error: 'Gagal mengambil data IPO' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
      }

      // Calculate performance stats
      const performanceStats: any = {};
      const metricsByPeriod: Record<number, number[]> = {};

      ipoListings?.forEach((ipo: any) => {
         const metrics = ipo.ipo_performance_metrics || [];
         metrics.forEach((metric: any) => {
            if (metric.period_days && metric.metric_value !== null) {
               if (!metricsByPeriod[metric.period_days]) {
                  metricsByPeriod[metric.period_days] = [];
               }
               metricsByPeriod[metric.period_days].push(metric.metric_value);
            }
         });
      });

      Object.keys(metricsByPeriod).forEach((period) => {
         const values = metricsByPeriod[parseInt(period)];
         performanceStats[`period_${period}`] = {
            avg: parseFloat((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)),
            min: Math.min(...values),
            max: Math.max(...values),
            count: values.length,
         };
      });

      // Prepare data for AI
      const analysisData = {
         underwriters: underwriters.map((uw: any) => ({
            id: uw.id,
            name: uw.name,
         })),
         sector: sector && sector !== 'all' ? sector : 'Semua Sektor',
         totalIPOs: ipoListings?.length || 0,
         performanceStats,
         ipoListings:
            ipoListings?.slice(0, 20).map((ipo: any) => ({
               ticker: ipo.ticker_symbol,
               company: ipo.company_name,
               date: ipo.ipo_date,
               price: ipo.ipo_price,
               sector: ipo.general_sector || ipo.specific_sector,
               metrics: (ipo.ipo_performance_metrics || []).map((m: any) => ({
                  metric_name: m.metric_name,
                  metric_value: m.metric_value,
                  period_days: m.period_days,
               })),
            })) || [],
      };

      // Get Gemini API key from environment
      const geminiApiKey = import.meta.env.GEMINI_API_KEY || import.meta.env.GOOGLE_API_KEY;
      if (!geminiApiKey) {
         console.error('GEMINI_API_KEY or GOOGLE_API_KEY is not set');
         return new Response(JSON.stringify({ error: 'AI service is not configured' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
      }

      // Initialize Gemini AI
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });

      // Prepare system instruction
      const systemInstruction = `Anda adalah asisten AI yang ahli dalam analisis performa underwriter IPO di Bursa Efek Indonesia (BEI/IHSG). 
Anda membantu pengguna memahami data performa underwriter, tren IPO, dan memberikan insight yang berguna.

Jawablah dengan struktur yang jelas:
- Bahasa Indonesia yang jelas dan mudah dipahami
- Data yang akurat dan relevan berdasarkan data yang diberikan
- Format output sesuai dengan schema yang diberikan
- Gunakan data performanceStats untuk membuat tabel performa per periode
- Berikan insight yang actionable
- Hindari memberikan saran investasi langsung, fokus pada analisis data`;

      // Prepare question based on analysis type
      const analysisQuestions: Record<string, string> = {
         performance: `Berdasarkan data performanceStats dan ipoListings yang diberikan, buat analisis performa underwriter dengan struktur berikut:

1. Title: "Analisis Performa [Nama Underwriter]" (atau nama-nama jika lebih dari satu)
2. Summary: Ringkasan singkat tentang underwriter, jumlah IPO yang di-handle, dan sektor yang dianalisis. Sertakan informasi tentang emiten-emiten yang sudah IPO.
3. Performance Table: Array dengan data dari performanceStats untuk setiap periode yang tersedia (period_1, period_7, period_30, period_180, period_365)
   - period: "Hari ke-1", "Hari ke-7", "Hari ke-30", "Hari ke-180", "Hari ke-365"
   - average_return: dari performanceStats.period_X.avg
   - min_return: dari performanceStats.period_X.min
   - max_return: dari performanceStats.period_X.max
4. Analysis Content: Analisis lengkap dalam bahasa Indonesia yang jelas dan terstruktur dengan paragraf yang rapi. WAJIB sertakan:
   - Daftar emiten yang sudah IPO: Sebutkan nama perusahaan (company), ticker symbol, tanggal IPO, dan harga IPO dari data ipoListings
   - Performa per emiten: Gunakan data metrics dari setiap emiten untuk memberikan insight tentang performa individual
   - Performa rata-rata per periode: Analisis statistik agregat
   - Tren performa dari waktu ke waktu: Bagaimana performa berubah dari periode ke periode
   - Insight tentang variasi return (min-max): Analisis volatilitas dan range return
   - Analisis mendalam tentang pola performa: Identifikasi pola-pola yang menarik dari data emiten
   - Sektor analysis: Jika ada data sektor, analisis performa per sektor
5. Insights (opsional): Array of key insights atau poin penting yang mencakup:
   - Insight tentang emiten-emiten terbaik dan terburuk
   - Pola performa yang menarik
   - Tren sektor jika relevan
6. Conclusion (opsional): Kesimpulan singkat yang merangkum temuan utama tentang performa underwriter dan emiten-emiten yang di-handle

PENTING: 
- Gunakan data ipoListings untuk menyebutkan emiten-emiten spesifik dalam analisis
- Sertakan informasi detail tentang emiten seperti ticker, nama perusahaan, tanggal IPO, dan harga IPO
- Analisis performa per emiten menggunakan data metrics yang tersedia
- Buat analisis yang informatif dan actionable berdasarkan data emiten yang konkret`,
         comparison: `Bandingkan performa underwriter yang dipilih. Buat analisis dengan struktur:
1. Title: "Perbandingan Performa [Nama-nama Underwriter]"
2. Summary: Ringkasan tentang underwriter yang dibandingkan
3. Sections: Minimal 2 sections yang menjelaskan perbandingan
4. Insights: Poin-poin perbedaan dan persamaan
5. Conclusion: Kesimpulan perbandingan`,
         sector: `Analisis performa underwriter di sektor yang dipilih. Struktur:
1. Title: "Analisis Performa [Nama Underwriter] di Sektor [Nama Sektor]"
2. Summary: Ringkasan tentang sektor dan performa
3. Sections: Analisis performa di sektor tersebut
4. Insights: Insight tentang performa di sektor ini`,
         trend: `Analisis tren performa underwriter dari waktu ke waktu. Struktur:
1. Title: "Analisis Tren Performa [Nama Underwriter]"
2. Summary: Ringkasan tentang tren
3. Sections: Analisis tren dari waktu ke waktu
4. Insights: Insight tentang tren`,
         recommendation: `Berdasarkan data performa, berikan rekomendasi. Struktur:
1. Title: "Rekomendasi Analisis [Nama Underwriter]"
2. Summary: Ringkasan
3. Sections: Rekomendasi dan insight
4. Insights: Poin-poin rekomendasi`,
      };

      const question = analysisQuestions[analysisType] || analysisQuestions.performance;
      const userQuestion = `${question}\n\nData yang tersedia:\n${JSON.stringify(analysisData, null, 2)}`;

      // Create JSON Schema manually to avoid reference issues
      const jsonSchema = {
         type: 'object',
         properties: {
            title: {
               type: 'string',
               description: 'Judul analisis (contoh: "Analisis Performa PT [Nama Underwriter]")',
            },
            summary: {
               type: 'string',
               description: 'Ringkasan singkat tentang underwriter, jumlah IPO yang di-handle, dan sektor',
            },
            performance_table: {
               type: 'array',
               description: 'Tabel performa per periode',
               items: {
                  type: 'object',
                  properties: {
                     period: {
                        type: 'string',
                        description: 'Periode waktu (contoh: "Hari ke-1", "Hari ke-7")',
                     },
                     average_return: {
                        type: 'number',
                        description: 'Return rata-rata dalam persen',
                     },
                     min_return: {
                        type: 'number',
                        description: 'Return minimal dalam persen',
                     },
                     max_return: {
                        type: 'number',
                        description: 'Return maksimal dalam persen',
                     },
                  },
                  required: ['period', 'average_return', 'min_return', 'max_return'],
               },
            },
            analysis_content: {
               type: 'string',
               description: 'Konten analisis lengkap dalam bahasa Indonesia yang jelas dan terstruktur dengan paragraf yang rapi',
            },
            insights: {
               type: 'array',
               description: 'Array of key insights atau poin penting (opsional)',
               items: {
                  type: 'string',
               },
            },
            conclusion: {
               type: 'string',
               description: 'Kesimpulan akhir dari analisis (opsional)',
            },
         },
         required: ['title', 'summary', 'analysis_content'],
      };

      // Call Gemini 2.5 Flash-Lite using SDK dengan structured output
      const response = await ai.models.generateContent({
         model: 'gemini-2.5-flash-lite',
         contents: [{ role: 'user', parts: [{ text: userQuestion }] }],
         config: {
            systemInstruction: systemInstruction,
            temperature: 0.7,
            maxOutputTokens: 2048, // Increased for structured output
            responseMimeType: 'application/json',
            responseJsonSchema: jsonSchema as any,
            thinkingConfig: {
               thinkingBudget: 0,
            },
         },
      });

      // Parse structured response
      let structuredData;
      try {
         const responseText = response.text || '{}';
         structuredData = JSON.parse(responseText);

         // Validate with Zod schema
         const validated = underwriterAnalysisSchema.parse(structuredData);

         return new Response(
            JSON.stringify({
               success: true,
               structured: true,
               data: validated,
            }),
            {
               status: 200,
               headers: { 'Content-Type': 'application/json' },
            }
         );
      } catch (parseError: any) {
         console.error('Error parsing structured response:', parseError);
         // Fallback to text response
         const responseText = response.text || 'Maaf, tidak dapat menghasilkan respons.';
         return new Response(
            JSON.stringify({
               success: true,
               structured: false,
               answer: responseText,
            }),
            {
               status: 200,
               headers: { 'Content-Type': 'application/json' },
            }
         );
      }
   } catch (error: any) {
      console.error('Error in AI chat API:', error);
      return new Response(
         JSON.stringify({
            error: error.message || 'Internal server error',
            details: error.name || 'Unknown error',
         }),
         { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
   }
};
