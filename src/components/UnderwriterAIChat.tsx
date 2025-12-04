import React, { useState, useEffect, useRef } from 'react';
import { Button } from './ui/Button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Sparkles, Loader2, RefreshCw, TrendingUp, Building2, BarChart3, Lightbulb, Search } from 'lucide-react';
import { cn } from '../lib/utils';

// Component untuk render structured analysis
function StructuredAnalysisView({ data, formatAIText }: { data: StructuredAnalysis; formatAIText: (text: string) => string }) {
   return (
      <div className="space-y-6 text-sm sm:text-base" style={{ lineHeight: '1.7' }}>
         {/* Title */}
         <h2 className="text-xl font-bold text-gray-900 mb-2">{data.title}</h2>

         {/* Summary */}
         <p className="text-gray-700 mb-4 leading-relaxed">{data.summary}</p>

         {/* Performance Table */}
         {data.performance_table && data.performance_table.length > 0 && (
            <div className="my-4">
               <h3 className="text-lg font-semibold text-gray-900 mb-3">Performa Rata-rata (Return Rata-rata IPO)</h3>
               <div className="overflow-x-auto">
                  <table className="min-w-full border border-gray-300 rounded-lg">
                     <thead className="bg-gray-50">
                        <tr>
                           <th className="px-4 py-2 text-left text-sm font-semibold text-gray-700 border-b border-gray-300">Periode</th>
                           <th className="px-4 py-2 text-right text-sm font-semibold text-gray-700 border-b border-gray-300">Return Rata-rata (%)</th>
                           <th className="px-4 py-2 text-right text-sm font-semibold text-gray-700 border-b border-gray-300">Minimal (%)</th>
                           <th className="px-4 py-2 text-right text-sm font-semibold text-gray-700 border-b border-gray-300">Maksimal (%)</th>
                        </tr>
                     </thead>
                     <tbody>
                        {data.performance_table.map((metric, mIdx) => (
                           <tr key={mIdx} className={mIdx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                              <td className="px-4 py-2 text-sm text-gray-700 border-b border-gray-200">{metric.period}</td>
                              <td className="px-4 py-2 text-sm text-right font-medium text-gray-900 border-b border-gray-200">{metric.average_return.toFixed(2)}%</td>
                              <td className="px-4 py-2 text-sm text-right text-gray-700 border-b border-gray-200">{metric.min_return.toFixed(2)}%</td>
                              <td className="px-4 py-2 text-sm text-right text-gray-700 border-b border-gray-200">{metric.max_return.toFixed(2)}%</td>
                           </tr>
                        ))}
                     </tbody>
                  </table>
               </div>
            </div>
         )}

         {/* Analysis Content */}
         {data.analysis_content && <div className="text-gray-700 leading-relaxed" dangerouslySetInnerHTML={{ __html: formatAIText(data.analysis_content) }} />}

         {/* Insights */}
         {data.insights && data.insights.length > 0 && (
            <div className="mt-6">
               <h3 className="text-lg font-semibold text-gray-900 mb-3">Insights</h3>
               <ul className="list-disc ml-6 space-y-2 text-gray-700">
                  {data.insights.map((insight, idx) => (
                     <li key={idx} className="leading-relaxed">
                        {insight}
                     </li>
                  ))}
               </ul>
            </div>
         )}

         {/* Conclusion */}
         {data.conclusion && (
            <div className="mt-6 p-4 bg-blue-50 border-l-4 border-blue-600 rounded">
               <h3 className="text-lg font-semibold text-gray-900 mb-2">Kesimpulan</h3>
               <p className="text-gray-700 leading-relaxed">{data.conclusion}</p>
            </div>
         )}
      </div>
   );
}

interface StructuredAnalysis {
   title: string;
   summary: string;
   performance_table?: Array<{
      period: string;
      average_return: number;
      min_return: number;
      max_return: number;
   }>;
   analysis_content: string;
   insights?: string[];
   conclusion?: string;
}

interface Message {
   id: string;
   text: string;
   isUser: boolean;
   timestamp: Date;
   structured?: StructuredAnalysis;
}

interface UnderwriterAIChatProps {
   underwritersData?: string; // JSON string of underwriters data
}

interface Underwriter {
   id: number;
   name: string;
}

interface Sector {
   name: string;
}

const analysisTypes = [
   { value: 'performance', label: 'Analisis Performa', icon: BarChart3 },
   { value: 'comparison', label: 'Perbandingan', icon: Search },
   { value: 'sector', label: 'Analisis Sektor', icon: Building2 },
   { value: 'trend', label: 'Analisis Tren', icon: TrendingUp },
   { value: 'recommendation', label: 'Rekomendasi', icon: Lightbulb },
];

export default function UnderwriterAIChat({ underwritersData }: UnderwriterAIChatProps) {
   const [open, setOpen] = useState(false);
   const [messages, setMessages] = useState<Message[]>([]);
   const [isLoading, setIsLoading] = useState(false);
   const [loadingData, setLoadingData] = useState(false);

   // Form state
   const [underwriters, setUnderwriters] = useState<Underwriter[]>([]);
   const [sectors, setSectors] = useState<Sector[]>([]);
   const [selectedUnderwriterIds, setSelectedUnderwriterIds] = useState<number[]>([]);
   const [selectedSector, setSelectedSector] = useState<string>('all');
   const [selectedAnalysisType, setSelectedAnalysisType] = useState<string>('performance');

   // Turnstile state
   const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
   const [turnstileWidgetId, setTurnstileWidgetId] = useState<string | null>(null);
   const [waitingForToken, setWaitingForToken] = useState(false);
   const turnstileTokenRef = useRef<string | null>(null);
   const tokenResolverRef = useRef<((token: string | null) => void) | null>(null);
   // Get Turnstile site key - must use PUBLIC_ prefix for client-side access in Astro
   const turnstileSiteKey = typeof window !== 'undefined' ? import.meta.env.PUBLIC_TURNSTILE_SITE_KEY || import.meta.env.TURNSTILE_SITE_KEY || null : null;

   // Load data when modal opens (only if data belum di-load)
   useEffect(() => {
      if (open && underwriters.length === 0 && !loadingData) {
         loadData();
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [open]);

   // Initialize Turnstile widget when modal opens
   useEffect(() => {
      if (!open || !turnstileSiteKey || typeof window === 'undefined') {
         return;
      }

      let retryCount = 0;
      const maxRetries = 100; // 10 seconds max wait (increased for React rendering)

      // Wait for Turnstile script to load and container to be available
      const initTurnstile = () => {
         retryCount++;

         if (retryCount > maxRetries) {
            return;
         }

         if (!(window as any).turnstile) {
            setTimeout(initTurnstile, 100);
            return;
         }

         // Reset token when modal opens
         setTurnstileToken(null);
         turnstileTokenRef.current = null;

         // Wait for DOM to be ready or create container if it doesn't exist
         let widgetContainer = document.getElementById('turnstile-widget');
         if (!widgetContainer) {
            // Create container if it doesn't exist
            widgetContainer = document.createElement('div');
            widgetContainer.id = 'turnstile-widget';
            widgetContainer.className = 'hidden';
            widgetContainer.style.display = 'none';
            // Try to append to dialog content, or body as fallback
            const dialogContent = document.querySelector('[role="dialog"]') || document.body;
            dialogContent.appendChild(widgetContainer);
         }

         // Render Turnstile widget (invisible mode)
         try {
            const widgetId = (window as any).turnstile.render('#turnstile-widget', {
               sitekey: turnstileSiteKey,
               callback: (token: string) => {
                  setTurnstileToken(token);
                  turnstileTokenRef.current = token;

                  // If we have a pending promise, resolve it immediately
                  if (tokenResolverRef.current) {
                     tokenResolverRef.current(token);
                     tokenResolverRef.current = null;
                  }
               },
               'error-callback': (error: any) => {
                  setTurnstileToken(null);
                  turnstileTokenRef.current = null;
               },
               'expired-callback': () => {
                  setTurnstileToken(null);
                  turnstileTokenRef.current = null;
               },
            });

            setTurnstileWidgetId(widgetId);
         } catch (error) {
            // Silent fail
         }
      };

      // Small delay to ensure DOM is ready
      setTimeout(initTurnstile, 100);

      return () => {
         // Cleanup widget when modal closes
         if (turnstileWidgetId && (window as any).turnstile) {
            (window as any).turnstile.remove(turnstileWidgetId);
            setTurnstileWidgetId(null);
         }
         setTurnstileToken(null);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [open, turnstileSiteKey]);

   // Reset form only when modal first opens (but keep messages)
   useEffect(() => {
      if (open && messages.length === 0) {
         // Only reset form if no messages exist (first time opening)
         setSelectedUnderwriterIds([]);
         setSelectedSector('all');
         setSelectedAnalysisType('performance');
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [open]);

   const loadData = async () => {
      setLoadingData(true);
      try {
         // Load underwriters
         const uwResponse = await fetch('/api/ai/data?type=underwriters');
         const uwData = await uwResponse.json();
         if (uwData.success) {
            setUnderwriters(uwData.data || []);
         }

         // Load sectors
         const sectorResponse = await fetch('/api/ai/data?type=sectors');
         const sectorData = await sectorResponse.json();
         if (sectorData.success) {
            setSectors(sectorData.data || []);
         }
      } catch (error) {
         console.error('Error loading data:', error);
      } finally {
         setLoadingData(false);
      }
   };

   const handleUnderwriterToggle = (id: number) => {
      setSelectedUnderwriterIds((prev) => {
         if (prev.includes(id)) {
            return prev.filter((uwId) => uwId !== id);
         } else {
            return [...prev, id];
         }
      });
   };

   const handleReset = () => {
      setSelectedUnderwriterIds([]);
      setSelectedSector('all');
      setSelectedAnalysisType('performance');
      setMessages([]);
   };

   // Reset form when modal first opens (but keep messages if any)
   useEffect(() => {
      if (open && messages.length === 0) {
         // Only reset form if no messages exist
         setSelectedUnderwriterIds([]);
         setSelectedSector('all');
         setSelectedAnalysisType('performance');
      }
   }, [open]);

   // Format AI response text untuk tampilan yang lebih rapi
   const formatAIText = (text: string) => {
      if (!text) return '';

      // Simple HTML escape (but preserve markdown formatting)
      const escapeHtml = (str: string) => {
         return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
      };

      // Process bold text (**text**)
      const processBold = (str: string) => {
         return str.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-gray-900">$1</strong>');
      };

      // Process text line by line
      const lines = text.split('\n');
      const formatted: string[] = [];
      let currentParagraph: string[] = [];
      let inList = false;
      let listType: 'ul' | 'ol' = 'ul';

      lines.forEach((line) => {
         const trimmed = line.trim();

         // Empty line - end current paragraph or list
         if (!trimmed) {
            if (currentParagraph.length > 0) {
               if (inList) {
                  const tag = listType === 'ol' ? 'ol' : 'ul';
                  const className = listType === 'ol' ? 'list-decimal' : 'list-disc';
                  const listContent = currentParagraph
                     .map((p) => {
                        const escaped = escapeHtml(p);
                        const bolded = processBold(escaped);
                        return `<li class="mb-1.5">${bolded}</li>`;
                     })
                     .join('');
                  formatted.push(`<${tag} class="${className} ml-6 mb-4 space-y-1">${listContent}</${tag}>`);
                  inList = false;
               } else {
                  const paraText = currentParagraph.join(' ');
                  const escaped = escapeHtml(paraText);
                  const bolded = processBold(escaped);
                  formatted.push(`<p class="mb-4 leading-relaxed text-gray-700">${bolded}</p>`);
               }
               currentParagraph = [];
            }
            return;
         }

         // Check if it's a heading (starts with ** or #)
         if (trimmed.match(/^(\*\*|#)+\s+/)) {
            if (currentParagraph.length > 0) {
               if (inList) {
                  const tag = listType === 'ol' ? 'ol' : 'ul';
                  const className = listType === 'ol' ? 'list-decimal' : 'list-disc';
                  const listContent = currentParagraph
                     .map((p) => {
                        const escaped = escapeHtml(p);
                        const bolded = processBold(escaped);
                        return `<li class="mb-1.5">${bolded}</li>`;
                     })
                     .join('');
                  formatted.push(`<${tag} class="${className} ml-6 mb-4 space-y-1">${listContent}</${tag}>`);
                  inList = false;
               } else {
                  const paraText = currentParagraph.join(' ');
                  const escaped = escapeHtml(paraText);
                  const bolded = processBold(escaped);
                  formatted.push(`<p class="mb-4 leading-relaxed text-gray-700">${bolded}</p>`);
               }
               currentParagraph = [];
            }
            const headingText = trimmed
               .replace(/^(\*\*|#)+\s+/, '')
               .replace(/\*\*/g, '')
               .trim();
            const escapedHeading = escapeHtml(headingText);
            formatted.push(`<h3 class="font-semibold text-lg mb-3 mt-6 first:mt-0 text-gray-900">${escapedHeading}</h3>`);
            return;
         }

         // Check if it's a numbered list
         if (trimmed.match(/^\d+\.\s+/)) {
            if (!inList && currentParagraph.length > 0) {
               const paraText = currentParagraph.join(' ');
               const escaped = escapeHtml(paraText);
               const bolded = processBold(escaped);
               formatted.push(`<p class="mb-4 leading-relaxed text-gray-700">${bolded}</p>`);
               currentParagraph = [];
            }
            if (!inList || listType !== 'ol') {
               if (inList && listType === 'ul') {
                  const listContent = currentParagraph
                     .map((p) => {
                        const escaped = escapeHtml(p);
                        const bolded = processBold(escaped);
                        return `<li class="mb-1.5">${bolded}</li>`;
                     })
                     .join('');
                  formatted.push(`<ul class="list-disc ml-6 mb-4 space-y-1">${listContent}</ul>`);
                  currentParagraph = [];
               }
               inList = true;
               listType = 'ol';
            }
            const listItem = trimmed.replace(/^\d+\.\s+/, '');
            currentParagraph.push(listItem);
            return;
         }

         // Check if it's a bullet list item
         if (trimmed.match(/^[-•*]\s+/)) {
            if (!inList && currentParagraph.length > 0) {
               const paraText = currentParagraph.join(' ');
               const escaped = escapeHtml(paraText);
               const bolded = processBold(escaped);
               formatted.push(`<p class="mb-4 leading-relaxed text-gray-700">${bolded}</p>`);
               currentParagraph = [];
            }
            if (!inList || listType !== 'ul') {
               if (inList && listType === 'ol') {
                  const listContent = currentParagraph
                     .map((p) => {
                        const escaped = escapeHtml(p);
                        const bolded = processBold(escaped);
                        return `<li class="mb-1.5">${bolded}</li>`;
                     })
                     .join('');
                  formatted.push(`<ol class="list-decimal ml-6 mb-4 space-y-1">${listContent}</ol>`);
                  currentParagraph = [];
               }
               inList = true;
               listType = 'ul';
            }
            const listItem = trimmed.replace(/^[-•*]\s+/, '');
            currentParagraph.push(listItem);
            return;
         }

         // Regular text line
         if (inList) {
            // End list and start new paragraph
            const tag = listType === 'ol' ? 'ol' : 'ul';
            const className = listType === 'ol' ? 'list-decimal' : 'list-disc';
            const listContent = currentParagraph
               .map((p) => {
                  const escaped = escapeHtml(p);
                  const bolded = processBold(escaped);
                  return `<li class="mb-1.5">${bolded}</li>`;
               })
               .join('');
            formatted.push(`<${tag} class="${className} ml-6 mb-4 space-y-1">${listContent}</${tag}>`);
            currentParagraph = [];
            inList = false;
         }
         currentParagraph.push(trimmed);
      });

      // Add remaining content
      if (currentParagraph.length > 0) {
         if (inList) {
            const tag = listType === 'ol' ? 'ol' : 'ul';
            const className = listType === 'ol' ? 'list-decimal' : 'list-disc';
            const listContent = currentParagraph
               .map((p) => {
                  const escaped = escapeHtml(p);
                  const bolded = processBold(escaped);
                  return `<li class="mb-1.5">${bolded}</li>`;
               })
               .join('');
            formatted.push(`<${tag} class="${className} ml-6 mb-4 space-y-1">${listContent}</${tag}>`);
         } else {
            const paraText = currentParagraph.join(' ');
            const escaped = escapeHtml(paraText);
            const bolded = processBold(escaped);
            formatted.push(`<p class="mb-4 leading-relaxed text-gray-700">${bolded}</p>`);
         }
      }

      return formatted.join('');
   };

   const handleAnalyze = async () => {
      if (selectedUnderwriterIds.length === 0) {
         return;
      }

      // Check Turnstile token if site key is configured
      let finalToken: string | null = null;

      // If site key is not configured, skip Turnstile verification
      if (!turnstileSiteKey) {
         // Continue without Turnstile verification
      } else if (turnstileSiteKey) {
         // Check if we have a valid token
         finalToken = turnstileToken || turnstileTokenRef.current;

         // If no token, trigger widget execution and wait for token
         if (!finalToken) {
            if (!turnstileWidgetId || typeof window === 'undefined' || !(window as any).turnstile) {
               alert('Verifikasi keamanan gagal. Silakan refresh halaman dan coba lagi.');
               return;
            }

            setWaitingForToken(true);

            // Create a promise that resolves when token is received
            const tokenPromise = new Promise<string | null>((resolve) => {
               let resolved = false;
               let checkInterval: NodeJS.Timeout | null = null;

               // Store resolver in ref so callback can resolve directly
               const wrappedResolve = (token: string | null) => {
                  if (!resolved) {
                     resolved = true;
                     clearTimeout(timeout);
                     if (checkInterval) clearInterval(checkInterval);
                     tokenResolverRef.current = null;
                     resolve(token);
                  }
               };

               tokenResolverRef.current = wrappedResolve;

               const timeout = setTimeout(() => {
                  if (!resolved) {
                     resolved = true;
                     if (checkInterval) clearInterval(checkInterval);
                     tokenResolverRef.current = null;
                     resolve(null);
                  }
               }, 20000); // 20 second timeout

               // For invisible mode, widget auto-executes on render
               // But we can manually trigger if needed
               try {
                  // Check if widget already has a token
                  let existingToken: string | null = null;
                  try {
                     existingToken = (window as any).turnstile.getResponse(turnstileWidgetId);
                  } catch (e) {
                     // Widget not ready yet
                  }

                  if (existingToken) {
                     resolved = true;
                     clearTimeout(timeout);
                     resolve(existingToken);
                     return;
                  }

                  // Reset and execute widget
                  try {
                     (window as any).turnstile.reset(turnstileWidgetId);
                     setTimeout(() => {
                        try {
                           (window as any).turnstile.execute(turnstileWidgetId);
                        } catch (executeError: any) {
                           // Silent - widget will auto-execute anyway
                        }
                     }, 200);
                  } catch (resetError) {
                     try {
                        (window as any).turnstile.execute(turnstileWidgetId);
                     } catch (e) {
                        // Ignore
                     }
                  }

                  // Poll for token using getResponse() method and ref
                  // Start polling immediately and more frequently
                  let pollCount = 0;
                  checkInterval = setInterval(() => {
                     pollCount++;
                     try {
                        // Try to get token directly from widget using getResponse()
                        let widgetResponse: string | null = null;
                        try {
                           widgetResponse = (window as any).turnstile.getResponse(turnstileWidgetId);
                        } catch (e) {
                           // getResponse might throw if widget not ready yet
                        }

                        // Check ref (updated by callback) - this is the most reliable
                        const refToken = turnstileTokenRef.current;
                        const stateToken = turnstileToken;

                        // Use widget response first, then ref, then state
                        const currentToken = widgetResponse || refToken || stateToken;

                        if (currentToken && currentToken.length > 0 && !resolved) {
                           resolved = true;
                           clearTimeout(timeout);
                           if (checkInterval) clearInterval(checkInterval);
                           // Update ref and state
                           turnstileTokenRef.current = currentToken;
                           setTurnstileToken(currentToken);
                           resolve(currentToken);
                        }
                     } catch (err) {
                        // Continue polling silently
                     }
                  }, 200); // Check every 200ms

                  // Cleanup on timeout
                  setTimeout(() => {
                     if (checkInterval) clearInterval(checkInterval);
                  }, 20000);
               } catch (error) {
                  clearTimeout(timeout);
                  if (checkInterval) clearInterval(checkInterval);
                  if (!resolved) {
                     resolved = true;
                     resolve(null);
                  }
               }
            });

            // Wait for token
            finalToken = await tokenPromise;
            setWaitingForToken(false);

            if (!finalToken) {
               alert('Verifikasi keamanan gagal. Silakan refresh halaman dan coba lagi.');
               return;
            }

            // Update state with final token
            if (finalToken) {
               setTurnstileToken(finalToken);
               turnstileTokenRef.current = finalToken;
            }
         }
      }

      // Final validation: if Turnstile is required but token is missing, don't proceed
      if (turnstileSiteKey && (!finalToken || finalToken.trim() === '')) {
         alert('Verifikasi keamanan gagal. Silakan refresh halaman dan coba lagi.');
         setIsLoading(false);
         return;
      }

      setIsLoading(true);
      // Don't clear messages, append new ones

      // Add user message
      const selectedUnderwriters = underwriters.filter((uw) => selectedUnderwriterIds.includes(uw.id));
      const analysisTypeLabel = analysisTypes.find((at) => at.value === selectedAnalysisType)?.label || 'Analisis';
      const sectorLabel = selectedSector === 'all' ? 'Semua Sektor' : selectedSector;

      const userMessage: Message = {
         id: Date.now().toString(),
         text: `Menganalisis ${selectedUnderwriters.map((uw) => uw.name).join(', ')} - ${analysisTypeLabel} - ${sectorLabel}`,
         isUser: true,
         timestamp: new Date(),
      };

      setMessages((prev) => [...prev, userMessage]);

      try {
         const response = await fetch('/api/ai/chat', {
            method: 'POST',
            headers: {
               'Content-Type': 'application/json',
            },
            body: JSON.stringify({
               underwriterIds: selectedUnderwriterIds,
               sector: selectedSector,
               analysisType: selectedAnalysisType,
               turnstileToken: finalToken || null, // Include Turnstile token
            }),
         });

         const data = await response.json();

         const aiMessage: Message = {
            id: (Date.now() + 1).toString(),
            text:
               data.success && data.structured
                  ? '' // Will be rendered from structured data
                  : data.success && data.answer
                  ? data.answer
                  : data.error || 'Maaf, terjadi kesalahan saat memproses analisis. Silakan coba lagi.',
            isUser: false,
            timestamp: new Date(),
            structured: data.success && data.structured ? data.data : undefined,
         };

         setMessages((prev) => [...prev, aiMessage]);

         // Reset Turnstile token after successful request
         if (turnstileWidgetId && typeof window !== 'undefined' && (window as any).turnstile) {
            (window as any).turnstile.reset(turnstileWidgetId);
            setTurnstileToken(null);
         }
      } catch (error) {
         console.error('Error sending analysis request:', error);
         const errorMessage: Message = {
            id: (Date.now() + 1).toString(),
            text: 'Maaf, terjadi kesalahan saat menghubungi AI. Silakan coba lagi.',
            isUser: false,
            timestamp: new Date(),
         };
         setMessages((prev) => [...prev, errorMessage]);

         // Reset Turnstile token on error
         if (turnstileWidgetId && typeof window !== 'undefined' && (window as any).turnstile) {
            (window as any).turnstile.reset(turnstileWidgetId);
            setTurnstileToken(null);
         }
      } finally {
         setIsLoading(false);
      }
   };

   // Expose open function globally
   useEffect(() => {
      if (typeof window !== 'undefined') {
         (window as any).showAIChatModal = () => setOpen(true);
      }
   }, []);

   return (
      <Dialog open={open} onOpenChange={setOpen}>
         <DialogContent className="!max-w-3xl !w-[calc(100vw-2rem)] sm:!w-full !h-[calc(100vh-2rem)] sm:!h-auto sm:!max-h-[85vh] !flex !flex-col !p-0 !gap-0 [&>button]:!right-3 [&>button]:!top-3 [&>button]:!w-8 [&>button]:!h-8 sm:[&>button]:!right-4 sm:[&>button]:!top-4 sm:[&>button]:!w-6 sm:[&>button]:!h-6">
            <DialogHeader className="px-3 sm:px-6 pt-4 sm:pt-6 pb-3 sm:pb-4 border-b flex-shrink-0 !text-left bg-gray-50">
               <div className="flex items-center gap-2 sm:gap-3">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
                     <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                     <DialogTitle className="text-base sm:text-lg font-bold !text-left text-gray-900">AI Analisa Underwriter</DialogTitle>
                  </div>
               </div>
            </DialogHeader>

            <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-3 sm:py-4 space-y-4 min-h-0 bg-white">
               {loadingData ? (
                  <div className="flex items-center justify-center py-8">
                     <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
                     <span className="ml-2 text-sm text-gray-500">Memuat data...</span>
                  </div>
               ) : (
                  <>
                     {/* Form Selection - Always visible */}
                     <div className="space-y-4">
                        {/* Underwriter Selection */}
                        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                           <label className="block text-sm font-medium text-gray-700 mb-2">
                              Pilih Underwriter <span className="text-red-500">*</span>
                           </label>
                           <div className="border border-gray-300 rounded-lg p-3 max-h-48 overflow-y-auto bg-white">
                              {underwriters.length === 0 ? (
                                 <p className="text-sm text-gray-500">Tidak ada data underwriter</p>
                              ) : (
                                 <div className="space-y-1.5">
                                    {underwriters.map((uw) => (
                                       <label key={uw.id} className={cn('flex items-center space-x-3 cursor-pointer p-2 rounded transition-colors', selectedUnderwriterIds.includes(uw.id) ? 'bg-blue-50' : 'hover:bg-gray-50')}>
                                          <input
                                             type="checkbox"
                                             checked={selectedUnderwriterIds.includes(uw.id)}
                                             onChange={() => handleUnderwriterToggle(uw.id)}
                                             className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:ring-offset-1"
                                          />
                                          <span className={cn('text-sm flex-1', selectedUnderwriterIds.includes(uw.id) ? 'text-blue-900 font-medium' : 'text-gray-700')}>{uw.name}</span>
                                       </label>
                                    ))}
                                 </div>
                              )}
                           </div>
                           {selectedUnderwriterIds.length > 0 && <p className="mt-2 text-xs text-gray-600">{selectedUnderwriterIds.length} underwriter dipilih</p>}
                        </div>

                        {/* Sector Selection */}
                        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                           <label className="block text-sm font-medium text-gray-700 mb-2">Pilih Sektor</label>
                           <Select value={selectedSector} onValueChange={setSelectedSector}>
                              <SelectTrigger className="w-full">
                                 <SelectValue placeholder="Pilih sektor" />
                              </SelectTrigger>
                              <SelectContent>
                                 <SelectItem value="all">Semua Sektor</SelectItem>
                                 {sectors.map((sector, index) => (
                                    <SelectItem key={index} value={sector.name}>
                                       {sector.name}
                                    </SelectItem>
                                 ))}
                              </SelectContent>
                           </Select>
                        </div>

                        {/* Analysis Type Selection */}
                        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                           <label className="block text-sm font-medium text-gray-700 mb-2">Jenis Analisis</label>
                           <Select value={selectedAnalysisType} onValueChange={setSelectedAnalysisType}>
                              <SelectTrigger className="w-full">
                                 <SelectValue placeholder="Pilih jenis analisis" />
                              </SelectTrigger>
                              <SelectContent>
                                 {analysisTypes.map((type) => {
                                    const IconComponent = type.icon;
                                    return (
                                       <SelectItem key={type.value} value={type.value}>
                                          <span className="flex items-center gap-2">
                                             <IconComponent className="w-4 h-4 text-gray-600" />
                                             <span>{type.label}</span>
                                          </span>
                                       </SelectItem>
                                    );
                                 })}
                              </SelectContent>
                           </Select>
                        </div>

                        {/* Turnstile Widget (Invisible) - Always render container */}
                        <div id="turnstile-widget" className="hidden" style={{ display: 'none' }}></div>

                        {/* Action Buttons */}
                        <div className="flex gap-3">
                           <Button onClick={handleAnalyze} disabled={selectedUnderwriterIds.length === 0 || isLoading || waitingForToken} className="flex-1">
                              {isLoading || waitingForToken ? (
                                 <>
                                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                    {waitingForToken ? 'Memverifikasi...' : 'Menganalisis...'}
                                 </>
                              ) : (
                                 <>
                                    <Sparkles className="w-4 h-4 mr-2" />
                                    Analisis Sekarang
                                 </>
                              )}
                           </Button>
                           {messages.length > 0 && !isLoading && (
                              <Button onClick={handleReset} variant="outline">
                                 <RefreshCw className="w-4 h-4 mr-2" />
                                 Reset
                              </Button>
                           )}
                        </div>
                     </div>

                     {/* Messages/Results */}
                     {messages.length > 0 && (
                        <div className="space-y-4 pt-6 border-t border-gray-200">
                           <div className="flex items-center gap-2 mb-2">
                              <Sparkles className="w-4 h-4 text-blue-600" />
                              <h3 className="text-sm font-medium text-gray-800">Hasil Analisis</h3>
                           </div>
                           {messages.map((message) => (
                              <div key={message.id} className={cn('flex items-start gap-3', message.isUser && 'flex-row-reverse')}>
                                 <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0', message.isUser ? 'bg-blue-600' : 'bg-blue-600')}>
                                    {message.isUser ? (
                                       <svg className="w-4 h-4 sm:w-5 sm:h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                       </svg>
                                    ) : (
                                       <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                                    )}
                                 </div>
                                 <div className={cn('flex-1 min-w-0', message.isUser && 'text-right')}>
                                    <div className={cn('inline-block rounded-lg break-words max-w-full', message.isUser ? 'bg-blue-600 text-white text-sm p-3' : 'bg-white text-gray-900 border border-gray-200 p-4 sm:p-5')}>
                                       {message.isUser ? (
                                          <p className="whitespace-pre-wrap">{message.text}</p>
                                       ) : message.structured ? (
                                          <StructuredAnalysisView data={message.structured} formatAIText={formatAIText} />
                                       ) : (
                                          <div className="text-sm sm:text-base" style={{ lineHeight: '1.7' }} dangerouslySetInnerHTML={{ __html: formatAIText(message.text) }} />
                                       )}
                                    </div>
                                 </div>
                              </div>
                           ))}

                           {isLoading && (
                              <div className="flex items-start gap-3">
                                 <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center flex-shrink-0">
                                    <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                                 </div>
                                 <div className="flex-1 bg-gray-100 border border-gray-200 rounded-lg p-3">
                                    <div className="flex items-center gap-2">
                                       <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                                       <span className="text-xs sm:text-sm text-gray-500">AI sedang menganalisis...</span>
                                    </div>
                                 </div>
                              </div>
                           )}
                        </div>
                     )}
                  </>
               )}
            </div>
         </DialogContent>
      </Dialog>
   );
}
