'use client';

import * as React from 'react';
import { useMemo, useState } from 'react';
import {
   Pagination,
   PaginationContent,
   PaginationEllipsis,
   PaginationItem,
   PaginationLink,
   PaginationNext,
   PaginationPrevious,
} from './ui/pagination';

// Helper function to convert name to slug (same as sanitizeSlug from lib/sanitize)
function nameToSlug(name: string): string {
  if (!name || typeof name !== 'string') {
    return '';
  }
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

interface PerformanceMetric {
   metric_name: string;
   metric_value: number;
   period_days: number;
}

interface IPOListing {
   id: number;
   ticker_symbol: string;
   company_name: string;
   ipo_date: string;
   ipo_price?: number;
   ipo_performance_metrics?: PerformanceMetric[];
}

interface Underwriter {
   id: number;
   name: string;
   total_ipos: number;
   performance_by_period: Record<number, { avg: number; min: number; max: number; count: number }>;
   ipo_listings: IPOListing[];
}

interface UnderwriterPerformanceProps {
   underwriters: string; // JSON string from Astro
}

function formatPercentage(value: number): string {
   const sign = value >= 0 ? '+' : '';
   return `${sign}${value.toFixed(2)}%`;
}

function getPeriodLabel(periodDays: number): string {
   if (periodDays === 1) return 'Hari 1';
   if (periodDays === 7) return 'Minggu 1';
   if (periodDays === 30) return 'Bulan 1';
   if (periodDays === 90) return 'Bulan 3';
   if (periodDays === 180) return 'Bulan 6';
   if (periodDays === 365) return 'Tahun 1';
   return `${periodDays} hari`;
}

export default function UnderwriterPerformance({ underwriters: underwritersJson }: UnderwriterPerformanceProps) {
   // Parse underwriters - memoized untuk avoid re-parsing
   const underwriters: Underwriter[] = useMemo(() => {
      try {
         if (typeof underwritersJson === 'string') {
            return JSON.parse(underwritersJson) || [];
         } else if (Array.isArray(underwritersJson)) {
            return underwritersJson;
         }
      } catch (error) {
         console.error('Error parsing underwriters:', error);
      }
      return [];
   }, [underwritersJson]);

   const [sortBy, setSortBy] = useState<'name' | 'total_ipos' | 'avg_performance'>('total_ipos');
   const [periodFilter, setPeriodFilter] = useState<number | null>(null);
   const [searchQuery, setSearchQuery] = useState('');
   const [currentPage, setCurrentPage] = useState(1);
   const itemsPerPage = 10;

   // Get available periods from all underwriters - memoized
   const availablePeriods: number[] = useMemo(() => {
      const periodSet = new Set<number>();
      underwriters.forEach((u) => {
         Object.keys(u.performance_by_period).forEach((p) => periodSet.add(parseInt(p)));
      });
      return Array.from(periodSet).sort((a, b) => a - b);
   }, [underwriters]);

   // Filter and sort underwriters - memoized
   const sortedUnderwriters = useMemo(() => {
      let filtered = [...underwriters];

      // Filter by search query
      if (searchQuery.trim()) {
         const query = searchQuery.toLowerCase().trim();
         filtered = filtered.filter((u) => u.name.toLowerCase().includes(query));
      }

      // Sort
      if (sortBy === 'total_ipos') {
         filtered.sort((a, b) => b.total_ipos - a.total_ipos);
      } else if (sortBy === 'avg_performance') {
         const period = periodFilter || 30;
         filtered.sort((a, b) => {
            const aAvg = a.performance_by_period[period]?.avg || 0;
            const bAvg = b.performance_by_period[period]?.avg || 0;
            return bAvg - aAvg;
         });
      } else {
         filtered.sort((a, b) => a.name.localeCompare(b.name));
      }

      return filtered;
   }, [underwriters, searchQuery, sortBy, periodFilter]);

   // Pagination logic
   const totalPages = Math.ceil(sortedUnderwriters.length / itemsPerPage);
   const startIndex = (currentPage - 1) * itemsPerPage;
   const endIndex = startIndex + itemsPerPage;
   const paginatedUnderwriters = sortedUnderwriters.slice(startIndex, endIndex);

   // Reset to page 1 when filters change
   React.useEffect(() => {
      setCurrentPage(1);
   }, [searchQuery, sortBy, periodFilter]);

   // Calculate column span for table cells
   const colSpan = 2 + Math.min(availablePeriods.length, 4) + 1;

   // Generate page numbers for pagination
   const getPageNumbers = () => {
      const pages: (number | 'ellipsis')[] = [];
      const maxVisible = 5;

      if (totalPages <= maxVisible) {
         for (let i = 1; i <= totalPages; i++) {
            pages.push(i);
         }
      } else {
         if (currentPage <= 3) {
            for (let i = 1; i <= 4; i++) {
               pages.push(i);
            }
            pages.push('ellipsis');
            pages.push(totalPages);
         } else if (currentPage >= totalPages - 2) {
            pages.push(1);
            pages.push('ellipsis');
            for (let i = totalPages - 3; i <= totalPages; i++) {
               pages.push(i);
            }
         } else {
            pages.push(1);
            pages.push('ellipsis');
            for (let i = currentPage - 1; i <= currentPage + 1; i++) {
               pages.push(i);
            }
            pages.push('ellipsis');
            pages.push(totalPages);
         }
      }

      return pages;
   };

   return (
      <div className="space-y-4">
         {/* Filters - Compact Design */}
         <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
            <div className="flex flex-col sm:flex-row gap-3 mb-3">
               {/* Search */}
               <div className="flex-1">
                  <input
                     type="text"
                     value={searchQuery}
                     onChange={(e) => setSearchQuery(e.target.value)}
                     placeholder="Cari nama underwriter..."
                     className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
               </div>
               {/* Sort */}
               <div className="sm:w-48">
                  <select 
                     value={sortBy} 
                     onChange={(e) => setSortBy(e.target.value as any)} 
                     className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                  >
                     <option value="name">Nama</option>
                     <option value="total_ipos">Total IPO</option>
                     <option value="avg_performance">Rata-rata Performa</option>
                  </select>
               </div>
               {sortBy === 'avg_performance' && (
                  <div className="sm:w-40">
                     <select
                        value={periodFilter || ''}
                        onChange={(e) => setPeriodFilter(e.target.value ? parseInt(e.target.value) : null)}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                     >
                        <option value="">Semua Periode</option>
                        {availablePeriods.map((period) => (
                           <option key={period} value={period}>
                              {getPeriodLabel(period)}
                           </option>
                        ))}
                     </select>
                  </div>
               )}
            </div>
            
            {/* Summary - Simple */}
            <div className="flex items-center justify-between text-xs text-gray-600 pt-2 border-t border-gray-100">
               <span>
                  {searchQuery ? (
                     <>Menampilkan <strong>{sortedUnderwriters.length}</strong> dari <strong>{underwriters.length}</strong> underwriter</>
                  ) : (
                     <>Total <strong>{underwriters.length}</strong> underwriter</>
                  )}
                  {totalPages > 1 && (
                     <> • Halaman <strong>{currentPage}</strong> dari <strong>{totalPages}</strong></>
                  )}
               </span>
               {searchQuery && (
                  <button
                     type="button"
                     onClick={() => {
                        setSearchQuery('');
                        setSortBy('total_ipos');
                        setPeriodFilter(null);
                     }}
                     className="text-blue-600 hover:text-blue-800 text-xs font-medium"
                  >
                     Reset
                  </button>
               )}
            </div>
         </div>

         {/* Table - Modern & Responsive */}
         <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-x-auto">
            <div className="min-w-full">
               <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                     <tr>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Nama Underwriter</th>
                        <th className="px-3 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider">Total IPO</th>
                        {availablePeriods.length > 0 &&
                           availablePeriods.slice(0, 4).map((period) => (
                              <th key={period} className="px-3 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider min-w-[100px]">
                                 {getPeriodLabel(period)}
                              </th>
                           ))}
                        <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider">Aksi</th>
                     </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                     {paginatedUnderwriters.length === 0 ? (
                        <tr>
                           <td colSpan={colSpan} className="px-6 py-12 text-center text-sm text-gray-500">
                              {searchQuery ? 'Tidak ada underwriter yang ditemukan' : 'Belum ada data underwriter'}
                           </td>
                        </tr>
                     ) : (
                        paginatedUnderwriters.map((underwriter) => {
                           const slug = nameToSlug(underwriter.name);
                           const detailUrl = `/underwriters/${slug}`;
                           return (
                              <tr 
                                 key={underwriter.id} 
                                 className="hover:bg-gray-50 transition-colors cursor-pointer"
                                 onClick={() => (window.location.href = detailUrl)}
                              >
                                 <td className="px-4 py-4">
                                    <div className="text-sm font-semibold text-gray-900">{underwriter.name}</div>
                                 </td>
                                 <td className="px-3 py-4 text-center">
                                    <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-50 text-blue-700">
                                       {underwriter.total_ipos} IPO
                                    </span>
                                 </td>
                                 {availablePeriods.slice(0, 4).map((period) => {
                                    const perf = underwriter.performance_by_period[period];
                                    if (!perf) {
                                       return (
                                          <td key={period} className="px-3 py-4 text-center">
                                             <span className="text-xs text-gray-400">-</span>
                                          </td>
                                       );
                                    }
                                    const avgColor = perf.avg >= 0 ? 'text-green-600' : 'text-red-600';
                                    return (
                                       <td key={period} className="px-3 py-4 text-center">
                                          <div className="flex flex-col gap-0.5">
                                             <div className={`text-sm font-semibold ${avgColor}`}>
                                                {formatPercentage(perf.avg)}
                                             </div>
                                             <div className="text-[10px] text-gray-500">
                                                {formatPercentage(perf.min)} / {formatPercentage(perf.max)}
                                             </div>
                                          </div>
                                       </td>
                                    );
                                 })}
                                 <td className="px-4 py-4 text-center">
                                    <a 
                                       href={detailUrl} 
                                       onClick={(e) => e.stopPropagation()} 
                                       className="inline-flex items-center text-xs font-medium text-blue-600 hover:text-blue-800"
                                    >
                                       Detail
                                       <svg className="ml-1 w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                       </svg>
                                    </a>
                                 </td>
                              </tr>
                           );
                        })
                     )}
                  </tbody>
               </table>
            </div>
         </div>

         {/* Pagination */}
         {totalPages > 1 && (
            <div className="flex justify-center pt-4">
               <Pagination>
                  <PaginationContent>
                     <PaginationItem>
                        <PaginationPrevious
                           href="#"
                           onClick={(e) => {
                              e.preventDefault();
                              if (currentPage > 1) {
                                 setCurrentPage(currentPage - 1);
                                 window.scrollTo({ top: 0, behavior: 'smooth' });
                              }
                           }}
                           className={currentPage === 1 ? 'pointer-events-none opacity-50' : ''}
                        />
                     </PaginationItem>

                     {getPageNumbers().map((page, index) => {
                        if (page === 'ellipsis') {
                           return (
                              <PaginationItem key={`ellipsis-${index}`}>
                                 <PaginationEllipsis />
                              </PaginationItem>
                           );
                        }

                        return (
                           <PaginationItem key={page}>
                              <PaginationLink
                                 href="#"
                                 onClick={(e) => {
                                    e.preventDefault();
                                    setCurrentPage(page);
                                    window.scrollTo({ top: 0, behavior: 'smooth' });
                                 }}
                                 isActive={currentPage === page}
                              >
                                 {page}
                              </PaginationLink>
                           </PaginationItem>
                        );
                     })}

                     <PaginationItem>
                        <PaginationNext
                           href="#"
                           onClick={(e) => {
                              e.preventDefault();
                              if (currentPage < totalPages) {
                                 setCurrentPage(currentPage + 1);
                                 window.scrollTo({ top: 0, behavior: 'smooth' });
                              }
                           }}
                           className={currentPage === totalPages ? 'pointer-events-none opacity-50' : ''}
                        />
                     </PaginationItem>
                  </PaginationContent>
               </Pagination>
            </div>
         )}
      </div>
   );
}
