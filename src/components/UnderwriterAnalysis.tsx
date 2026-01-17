import React, { useState, useEffect, useMemo } from 'react';

// Types
interface UnderwriterPerformance {
   avg: number;
   min: number;
   max: number;
   count: number;
}

interface UnderwriterData {
   id: number;
   name: string;
   total_ipos: number;
   performance_by_period: Record<number, UnderwriterPerformance>;
   ipo_listings: IPOListing[];
}

interface IPOListing {
   id: number;
   ticker_symbol: string;
   company_name: string;
   ipo_date: string;
   ipo_price: number;
   general_sector?: string;
   specific_sector?: string;
   ipo_performance_metrics?: any[];
   underwriters: Array<{ id: number; name: string }>;
}

interface CombinedPerformance {
   total_ipos: number;
   performance_by_period: Record<number, UnderwriterPerformance>;
   ipo_listings: IPOListing[];
}

interface Props {
   underwritersData: string;
}

export default function UnderwriterAnalysis({ underwritersData }: Props) {
   const underwritersList: UnderwriterData[] = useMemo(() => {
      try {
         const data = JSON.parse(underwritersData);
         return data;
      } catch (e) {
         return [];
      }
   }, [underwritersData]);

   useEffect(() => {
      // Component mounted
   }, [underwritersList]);

   const [selectedUnderwriters, setSelectedUnderwriters] = useState<number[]>([0]);
   const [numberOfSlots, setNumberOfSlots] = useState(1);
   const [combinedPerformance, setCombinedPerformance] = useState<CombinedPerformance | null>(null);
   const [isLoading, setIsLoading] = useState(false);
   const [modalData, setModalData] = useState<{ ticker: string; company: string; date: string; underwriters: Array<{ id: number; name: string }> } | null>(null);

   // Calculate combined performance when selection changes
   useEffect(() => {
      const activeIds = selectedUnderwriters.filter((id) => id > 0);

      if (activeIds.length === 0) {
         setCombinedPerformance(null);
         return;
      }

      setIsLoading(true);
      try {
         const selectedData = activeIds
            .map((id) => {
               // Normalize both to strings for comparison
               const found = underwritersList.find((uw) => String(uw.id) === String(id));
               return found;
            })
            .filter((uw): uw is UnderwriterData => uw !== undefined);

         if (selectedData.length === 0) {
            setCombinedPerformance(null);
            setIsLoading(false);
            return;
         }

         // Combine performance by period
         const allPeriods = new Set<number>();
         selectedData.forEach((uw) => {
            Object.keys(uw.performance_by_period || {}).forEach((key) => {
               allPeriods.add(parseInt(key));
            });
         });

         const combinedPerformanceByPeriod: Record<number, UnderwriterPerformance> = {};
         allPeriods.forEach((period) => {
            const perfs = selectedData.map((uw) => uw.performance_by_period?.[period]).filter((p): p is UnderwriterPerformance => p !== undefined);

            if (perfs.length === 0) return;

            const sumAvg = perfs.reduce((acc, p) => acc + p.avg, 0);
            const avg = sumAvg / perfs.length;

            combinedPerformanceByPeriod[period] = {
               avg: parseFloat(avg.toFixed(2)),
               min: Math.min(...perfs.map((p) => p.min)),
               max: Math.max(...perfs.map((p) => p.max)),
               count: perfs.reduce((acc, p) => acc + (p.count || 0), 0),
            };
         });

         // Combine IPO listings
         const ipoMap = new Map<number, IPOListing>();
         selectedData.forEach((uw) => {
            (uw.ipo_listings || []).forEach((ipo) => {
               if (!ipoMap.has(ipo.id)) {
                  ipoMap.set(ipo.id, { ...ipo, underwriters: [...(ipo.underwriters || [])] });
               } else {
                  const existing = ipoMap.get(ipo.id)!;
                  (ipo.underwriters || []).forEach((newUw) => {
                     if (!existing.underwriters.some((eu) => eu.id === newUw.id)) {
                        existing.underwriters.push(newUw);
                     }
                  });
               }
            });
         });

         const ipoList = Array.from(ipoMap.values()).sort((a, b) => new Date(b.ipo_date).getTime() - new Date(a.ipo_date).getTime());

         setCombinedPerformance({
            total_ipos: ipoList.length,
            performance_by_period: combinedPerformanceByPeriod,
            ipo_listings: ipoList,
         });
      } catch (e) {
         console.error('Error calculating combined performance', e);
         setCombinedPerformance(null);
      } finally {
         setIsLoading(false);
      }
   }, [selectedUnderwriters, underwritersList]);

   // Handlers
   const handleUnderwriterChange = (index: number, value: string) => {
      const newSelected = [...selectedUnderwriters];
      const selectedId = value ? parseInt(value, 10) : 0;

      while (newSelected.length < numberOfSlots) {
         newSelected.push(0);
      }

      newSelected[index] = selectedId;

      // Remove duplicates
      if (selectedId > 0) {
         for (let i = 0; i < newSelected.length; i++) {
            if (i !== index && newSelected[i] === selectedId) {
               newSelected[i] = 0;
            }
         }
      }

      setSelectedUnderwriters(newSelected);
   };

   const addUnderwriterSlot = () => {
      setNumberOfSlots((prev) => prev + 1);
      setSelectedUnderwriters((prev) => [...prev, 0]);
   };

   const removeUnderwriter = (index: number) => {
      const newSelected = [...selectedUnderwriters];
      newSelected[index] = 0;
      setSelectedUnderwriters(newSelected);
   };

   const removeUnderwriterSlot = (index: number) => {
      if (numberOfSlots <= 1) return;

      const newSelected = selectedUnderwriters.filter((_, i) => i !== index);
      setSelectedUnderwriters(newSelected);
      setNumberOfSlots((prev) => prev - 1);
   };

   // Utility functions
   const getPeriodLabel = (periodDays: number): string => {
      if (periodDays === 1) return 'Hari 1';
      if (periodDays === 7) return 'Minggu 1';
      if (periodDays === 30) return 'Bulan 1';
      if (periodDays === 90) return 'Bulan 3';
      if (periodDays === 180) return 'Bulan 6';
      if (periodDays === 365) return 'Tahun 1';
      return `${periodDays} hari`;
   };

   const getPerformanceRating = (avg: number) => {
      if (avg >= 30) {
         return {
            label: 'Sangat Bagus',
            color: 'text-green-700',
            bgColor: 'bg-green-100',
         };
      } else if (avg >= 15) {
         return {
            label: 'Bagus',
            color: 'text-green-600',
            bgColor: 'bg-green-50',
         };
      } else if (avg >= 5) {
         return {
            label: 'Cukup',
            color: 'text-yellow-600',
            bgColor: 'bg-yellow-50',
         };
      } else if (avg >= 0) {
         return {
            label: 'Rendah',
            color: 'text-orange-600',
            bgColor: 'bg-orange-50',
         };
      } else {
         return {
            label: 'Buruk',
            color: 'text-red-600',
            bgColor: 'bg-red-50',
         };
      }
   };

   const formatDate = (dateString: string): string => {
      const date = new Date(dateString);
      return new Intl.DateTimeFormat('id-ID', {
         day: 'numeric',
         month: 'long',
         year: 'numeric',
      }).format(date);
   };

   const formatCurrency = (value: number): string => {
      return new Intl.NumberFormat('id-ID', {
         style: 'currency',
         currency: 'IDR',
         minimumFractionDigits: 0,
         maximumFractionDigits: 0,
      }).format(value);
   };

   // Get selected names for summary
   const selectedNames = selectedUnderwriters
      .filter((id) => id > 0)
      .map((id) => underwritersList.find((uw) => String(uw.id) === String(id))?.name)
      .filter((name): name is string => name !== undefined);

   // Render performance summary
   const renderSummary = () => {
      if (!combinedPerformance) return null;

      const periods = Object.keys(combinedPerformance.performance_by_period)
         .map((p) => parseInt(p))
         .sort((a, b) => a - b);

      if (periods.length === 0) return null;

      const firstPeriod = periods[0];
      const firstPerf = combinedPerformance.performance_by_period[firstPeriod];
      const rating = getPerformanceRating(firstPerf.avg);
      const bestPeriod = periods.reduce((best, period) => {
         const perf = combinedPerformance.performance_by_period[period];
         const bestPerf = combinedPerformance.performance_by_period[best];
         return perf.avg > bestPerf.avg ? period : best;
      }, periods[0]);

      return (
         <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
               <p className="text-xs sm:text-sm text-gray-600 mb-1">Total IPO</p>
               <p className="text-2xl sm:text-3xl font-bold text-gray-900">{combinedPerformance.total_ipos}</p>
               <p className="text-xs text-gray-500 mt-1">Semua IPO dari underwriter yang dipilih</p>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
               <p className="text-xs sm:text-sm text-gray-600 mb-1">Rata-rata Performa</p>
               <p className={`text-2xl sm:text-3xl font-bold ${firstPerf.avg >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {firstPerf.avg >= 0 ? '+' : ''}
                  {firstPerf.avg.toFixed(2)}%
               </p>
               <p className="text-xs text-gray-500 mt-1">{getPeriodLabel(firstPeriod)}</p>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
               <p className="text-xs sm:text-sm text-gray-600 mb-1">Rating Performa</p>
               <p className={`text-xl sm:text-2xl font-bold ${rating.color}`}>{rating.label}</p>
               <p className="text-xs text-gray-500 mt-1">Performa baik, fair rata-rata return di atas 15%</p>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
               <p className="text-xs sm:text-sm text-gray-600 mb-1">Periode Tersedia</p>
               <p className="text-2xl sm:text-3xl font-bold text-gray-900">{periods.length}</p>
               <p className="text-xs text-gray-500 mt-1">Periode analisis</p>
            </div>
         </div>
      );
   };

   // Render performance table
   const renderPerformanceTable = () => {
      if (!combinedPerformance) return null;

      const periods = Object.keys(combinedPerformance.performance_by_period)
         .map((p) => parseInt(p))
         .sort((a, b) => a - b);

      if (periods.length === 0) return null;

      return (
         <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 sm:p-6 mb-6">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-4">Rincian Performa per Periode</h2>
            <div className="overflow-x-auto -mx-4 sm:mx-0">
               <table className="w-full min-w-[600px]">
                  <thead>
                     <tr className="border-b border-gray-200 bg-gray-50">
                        <th className="px-3 sm:px-4 py-3 text-left text-xs sm:text-sm font-semibold text-gray-700">PERIODE</th>
                        <th className="px-3 sm:px-4 py-3 text-left text-xs sm:text-sm font-semibold text-gray-700">RATA-RATA</th>
                        <th className="px-3 sm:px-4 py-3 text-left text-xs sm:text-sm font-semibold text-gray-700">MINIMUM</th>
                        <th className="px-3 sm:px-4 py-3 text-left text-xs sm:text-sm font-semibold text-gray-700">MAKSIMUM</th>
                        <th className="px-3 sm:px-4 py-3 text-left text-xs sm:text-sm font-semibold text-gray-700">JUMLAH DATA</th>
                        <th className="px-3 sm:px-4 py-3 text-left text-xs sm:text-sm font-semibold text-gray-700">RATING</th>
                     </tr>
                  </thead>
                  <tbody>
                     {periods.map((period) => {
                        const perf = combinedPerformance.performance_by_period[period];
                        const rating = getPerformanceRating(perf.avg);
                        return (
                           <tr key={period} className="border-b border-gray-100 hover:bg-gray-50">
                              <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm font-medium text-gray-900">{getPeriodLabel(period)}</td>
                              <td className={`px-3 sm:px-4 py-3 text-xs sm:text-sm font-semibold ${perf.avg >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                 {perf.avg >= 0 ? '+' : ''}
                                 {perf.avg.toFixed(2)}%
                              </td>
                              <td className={`px-3 sm:px-4 py-3 text-xs sm:text-sm ${perf.min >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                 {perf.min >= 0 ? '+' : ''}
                                 {perf.min.toFixed(2)}%
                              </td>
                              <td className={`px-3 sm:px-4 py-3 text-xs sm:text-sm ${perf.max >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                 {perf.max >= 0 ? '+' : ''}
                                 {perf.max.toFixed(2)}%
                              </td>
                              <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm text-gray-600">{perf.count} IPO</td>
                              <td className="px-3 sm:px-4 py-3">
                                 <span className={`inline-flex px-2 py-1 text-xs font-medium rounded ${rating.bgColor} ${rating.color}`}>{rating.label}</span>
                              </td>
                           </tr>
                        );
                     })}
                  </tbody>
               </table>
            </div>
         </div>
      );
   };

   // Render IPO list
   const renderIPOList = () => {
      if (!combinedPerformance || combinedPerformance.ipo_listings.length === 0) return null;

      return (
         <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 sm:p-6">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-4">Daftar IPO yang Ditangani</h2>
            <p className="text-xs sm:text-sm text-gray-600 mb-4">Berikut adalah daftar lengkap IPO yang pernah ditangani oleh {selectedNames.join(', ')} di Bursa Efek Indonesia.</p>
            <div className="overflow-x-auto -mx-4 sm:mx-0">
               <table className="w-full min-w-[800px]">
                  <thead>
                     <tr className="border-b border-gray-200 bg-gray-50">
                        <th className="px-3 sm:px-4 py-3 text-left text-xs sm:text-sm font-semibold text-gray-700">TICKER</th>
                        <th className="px-3 sm:px-4 py-3 text-left text-xs sm:text-sm font-semibold text-gray-700">NAMA PERUSAHAAN</th>
                        <th className="px-3 sm:px-4 py-3 text-left text-xs sm:text-sm font-semibold text-gray-700">TANGGAL IPO</th>
                        <th className="px-3 sm:px-4 py-3 text-left text-xs sm:text-sm font-semibold text-gray-700">SEKTOR</th>
                        <th className="px-3 sm:px-4 py-3 text-left text-xs sm:text-sm font-semibold text-gray-700">HARGA IPO</th>
                        <th className="px-3 sm:px-4 py-3 text-left text-xs sm:text-sm font-semibold text-gray-700">UNDERWRITER</th>
                     </tr>
                  </thead>
                  <tbody>
                     {combinedPerformance.ipo_listings.map((ipo) => (
                        <tr key={ipo.id} className="border-b border-gray-100 hover:bg-gray-50">
                           <td className="px-3 sm:px-4 py-3">
                              <a href={`/underwriters/${ipo.ticker_symbol.toLowerCase()}`} className="text-xs sm:text-sm font-bold text-blue-600 hover:text-blue-800 hover:underline">
                                 {ipo.ticker_symbol}
                              </a>
                           </td>
                           <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm text-gray-900">{ipo.company_name}</td>
                           <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm text-gray-600">{formatDate(ipo.ipo_date)}</td>
                           <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm text-gray-600">
                              <div className="max-w-[200px]">
                                 <div className="font-medium">{ipo.general_sector || '-'}</div>
                                 {ipo.specific_sector && <div className="text-xs text-gray-500">{ipo.specific_sector}</div>}
                              </div>
                           </td>
                           <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm font-medium text-gray-900">{formatCurrency(ipo.ipo_price)}</td>
                           <td className="px-3 sm:px-4 py-3">
                              {ipo.underwriters.length > 1 ? (
                                 <button
                                    type="button"
                                    onClick={() =>
                                       setModalData({
                                          ticker: ipo.ticker_symbol,
                                          company: ipo.company_name,
                                          date: ipo.ipo_date,
                                          underwriters: ipo.underwriters,
                                       })
                                    }
                                    className="text-xs sm:text-sm text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                                 >
                                    Lihat detail lengkap
                                 </button>
                              ) : (
                                 <span className="text-xs sm:text-sm text-gray-600">{ipo.underwriters[0]?.name || '-'}</span>
                              )}
                           </td>
                        </tr>
                     ))}
                  </tbody>
               </table>
            </div>
         </div>
      );
   };

   const SearchableDropdown = ({
      options,
      value,
      onChange,
      placeholder = '-- Pilih Underwriter --',
      disabled = false,
      index,
   }: {
      options: UnderwriterData[];
      value: number;
      onChange: (index: number, value: string) => void;
      placeholder?: string;
      disabled?: boolean;
      index: number;
   }) => {
      const [isOpen, setIsOpen] = useState(false);
      const [searchTerm, setSearchTerm] = useState('');
      const containerRef = React.useRef<HTMLDivElement>(null);

      const selectedOption = options.find((opt) => String(opt.id) === String(value));

      const filteredOptions = useMemo(() => {
         if (!searchTerm) return options;
         return options.filter((opt) => opt.name.toLowerCase().includes(searchTerm.toLowerCase()));
      }, [options, searchTerm]);

      useEffect(() => {
         const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
               setIsOpen(false);
            }
         };
         document.addEventListener('mousedown', handleClickOutside);
         return () => document.removeEventListener('mousedown', handleClickOutside);
      }, []);

      return (
         <div className="relative flex-1 min-w-0" ref={containerRef}>
            <div
               className={`flex items-center justify-between px-3 py-2 border border-gray-300 rounded-lg bg-white cursor-pointer focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 text-sm ${disabled ? 'bg-gray-100 cursor-not-allowed opacity-75' : ''}`}
               onClick={() => !disabled && setIsOpen(!isOpen)}
            >
               <span className={`truncate ${!selectedOption ? 'text-gray-500' : 'text-gray-900 font-medium'}`}>{selectedOption ? selectedOption.name : placeholder}</span>
               <svg className={`w-4 h-4 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
               </svg>
            </div>

            {isOpen && (
               <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden animate-in fade-in zoom-in duration-100 origin-top">
                  <div className="p-2 border-b border-gray-100 bg-gray-50">
                     <div className="relative">
                        <input
                           autoFocus
                           type="text"
                           className="w-full px-3 py-1.5 pl-8 text-sm bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                           placeholder="Cari underwriter..."
                           value={searchTerm}
                           onChange={(e) => setSearchTerm(e.target.value)}
                           onClick={(e) => e.stopPropagation()}
                        />
                        <svg className="absolute left-2.5 top-2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                           <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                     </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto overscroll-contain">
                     {filteredOptions.length > 0 ? (
                        filteredOptions.map((opt) => (
                           <div
                              key={opt.id}
                              className={`px-3 py-2.5 text-sm cursor-pointer hover:bg-blue-50 transition-colors ${String(opt.id) === String(value) ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-gray-700'}`}
                              onClick={() => {
                                 onChange(index, String(opt.id));
                                 setIsOpen(false);
                                 setSearchTerm('');
                              }}
                           >
                              <div className="flex items-center justify-between">
                                 <span className="truncate">{opt.name}</span>
                                 {String(opt.id) === String(value) && (
                                    <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                       <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                    </svg>
                                 )}
                              </div>
                           </div>
                        ))
                     ) : (
                        <div className="px-3 py-4 text-sm text-center text-gray-500 italic">Underwriter tidak ditemukan</div>
                     )}
                  </div>
               </div>
            )}
         </div>
      );
   };

   return (
      <div className="space-y-6">
         {/* Selection Box */}
         <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-0 mb-4">
               <h2 className="text-lg sm:text-xl font-bold text-gray-900">Pilih Underwriter</h2>
               <button type="button" onClick={addUnderwriterSlot} className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors flex items-center justify-center gap-2">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  <span>Tambah Underwriter</span>
               </button>
            </div>

            <div className="space-y-3 sm:space-y-4">
               {Array.from({ length: numberOfSlots }).map((_, index) => {
                  const currentId = selectedUnderwriters[index] || 0;
                  const availableUnderwriters = underwritersList.filter((uw) => {
                     const alreadySelected = selectedUnderwriters.some((id, i) => i !== index && String(id) === String(uw.id));
                     return !alreadySelected || String(uw.id) === String(currentId);
                  });

                  return (
                     <div key={index} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                        <label className="w-full sm:w-32 text-sm font-medium text-gray-700 flex-shrink-0">Underwriter {index + 1}:</label>
                        <div className="flex-1 flex items-stretch sm:items-center gap-2 min-w-0">
                           <SearchableDropdown index={index} options={availableUnderwriters} value={currentId} onChange={handleUnderwriterChange} disabled={isLoading} />

                           {currentId > 0 ? (
                              <button
                                 type="button"
                                 onClick={() => removeUnderwriter(index)}
                                 className="px-3 sm:px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap flex-shrink-0 shadow-sm min-w-[70px]"
                                 title="Hapus underwriter ini"
                              >
                                 Hapus
                              </button>
                           ) : numberOfSlots > 1 ? (
                              <button
                                 type="button"
                                 onClick={() => removeUnderwriterSlot(index)}
                                 className="px-3 py-2 text-sm text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors flex-shrink-0 border border-gray-300 min-w-[44px] flex items-center justify-center"
                                 title="Hapus slot ini"
                              >
                                 <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                 </svg>
                              </button>
                           ) : null}
                        </div>
                     </div>
                  );
               })}
            </div>

            {selectedNames.length > 0 && (
               <div className="mt-4 p-3 bg-blue-50 rounded-lg">
                  <p className="text-xs sm:text-sm text-blue-800">
                     <strong>Underwriter yang dipilih:</strong> <span className="block sm:inline mt-1 sm:mt-0">{selectedNames.join(', ')}</span>
                  </p>
               </div>
            )}
         </div>

         {/* Loading State */}
         {isLoading && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-12 text-center">
               <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
               <p className="text-gray-600 text-lg mt-4">Memuat data performa...</p>
            </div>
         )}

         {/* Results */}
         {!isLoading && combinedPerformance && (
            <>
               {renderSummary()}
               {renderPerformanceTable()}
               {renderIPOList()}
            </>
         )}

         {/* Empty State */}
         {!isLoading && !combinedPerformance && (
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-12 text-center">
               <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                     strokeLinecap="round"
                     strokeLinejoin="round"
                     strokeWidth={2}
                     d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                  />
               </svg>
               <p className="mt-4 text-gray-600">Klik "Tambah Underwriter" dan pilih underwriter untuk melihat analisis performa gabungan</p>
            </div>
         )}

         {/* Modal */}
         {modalData && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={() => setModalData(null)}>
               <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-between mb-4">
                     <h3 className="text-xl font-bold text-gray-900">{modalData.ticker}</h3>
                     <button type="button" onClick={() => setModalData(null)} className="text-gray-400 hover:text-gray-600 transition-colors">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                           <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                     </button>
                  </div>

                  <div className="space-y-2 mb-4 text-sm text-gray-600">
                     <p>
                        <strong>Perusahaan:</strong> {modalData.company}
                     </p>
                     <p>
                        <strong>Tanggal IPO:</strong> {formatDate(modalData.date)}
                     </p>
                  </div>

                  <div>
                     <p className="font-semibold text-gray-900 mb-2 text-sm">Underwriter:</p>
                     <ul className="space-y-1">
                        {modalData.underwriters.map((uw) => (
                           <li key={uw.id} className="text-sm text-gray-700">
                              • {uw.name}
                           </li>
                        ))}
                     </ul>
                  </div>

                  <div className="mt-6 flex justify-end">
                     <button type="button" onClick={() => setModalData(null)} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium">
                        Tutup
                     </button>
                  </div>
               </div>
            </div>
         )}
      </div>
   );
}
