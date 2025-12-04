import { z } from 'zod';

// Schema yang lebih sederhana untuk menghindari nesting depth yang terlalu dalam
export const underwriterAnalysisSchema = z.object({
  title: z.string().describe('Judul analisis (contoh: "Analisis Performa PT [Nama Underwriter]")'),
  summary: z.string().describe('Ringkasan singkat tentang underwriter, jumlah IPO yang di-handle, dan sektor'),
  performance_table: z.array(z.object({
    period: z.string().describe('Periode waktu (contoh: "Hari ke-1", "Hari ke-7")'),
    average_return: z.number().describe('Return rata-rata dalam persen'),
    min_return: z.number().describe('Return minimal dalam persen'),
    max_return: z.number().describe('Return maksimal dalam persen'),
  })).optional().describe('Tabel performa per periode'),
  analysis_content: z.string().describe('Konten analisis lengkap dalam bahasa Indonesia yang jelas dan terstruktur dengan paragraf yang rapi'),
  insights: z.array(z.string()).optional().describe('Array of key insights atau poin penting (opsional)'),
  conclusion: z.string().optional().describe('Kesimpulan akhir dari analisis (opsional)'),
});

