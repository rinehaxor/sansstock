'use client';

import * as React from 'react';
import { useMemo, useState, useEffect } from 'react';
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from './ui/pagination';
import { getOptimizedImageUrl, truncateText } from '../lib/utils';

interface Article {
   id: number;
   title: string;
   slug: string;
   summary: string | null;
   thumbnail_url: string | null;
   thumbnail_alt: string | null;
   published_at: string | null;
   created_at: string;
   views_count: number | null;
   categories: {
      id: number;
      name: string;
      slug: string;
   } | null;
}

interface NewsListProps {
   articles: string; // JSON string from Astro
   initialPage?: number;
}

function formatTimeAgo(dateString: string | null): string {
   if (!dateString) return 'Baru saja';

   const date = new Date(dateString);
   const now = new Date();
   const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

   if (diffInSeconds < 60) return 'Baru saja';
   if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} menit yang lalu`;
   if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} jam yang lalu`;
   if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)} hari yang lalu`;
   if (diffInSeconds < 2592000) return `${Math.floor(diffInSeconds / 604800)} minggu yang lalu`;
   return `${Math.floor(diffInSeconds / 2592000)} bulan yang lalu`;
}

export default function NewsList({ articles: articlesJson, initialPage = 1 }: NewsListProps) {
   // Parse articles - memoized
   const allArticles: Article[] = useMemo(() => {
      try {
         if (typeof articlesJson === 'string') {
            return JSON.parse(articlesJson) || [];
         } else if (Array.isArray(articlesJson)) {
            return articlesJson;
         }
      } catch (error) {
         console.error('Error parsing articles:', error);
      }
      return [];
   }, [articlesJson]);

   const [currentPage, setCurrentPage] = useState(initialPage);
   // Inisialisasi langsung dari window.innerWidth agar tidak ada "flip" saat hydration
   const [isMobile, setIsMobile] = useState<boolean>(() => {
      if (typeof window !== 'undefined') {
         return window.innerWidth < 640;
      }
      return false;
   });
   const itemsPerPage = 10;

   // Update isMobile on resize
   useEffect(() => {
      const checkMobile = () => {
         setIsMobile(window.innerWidth < 640);
      };

      window.addEventListener('resize', checkMobile);
      return () => window.removeEventListener('resize', checkMobile);
   }, []);

   // Pagination logic
   const totalPages = Math.ceil(allArticles.length / itemsPerPage);
   const startIndex = (currentPage - 1) * itemsPerPage;
   const endIndex = startIndex + itemsPerPage;
   const paginatedArticles = allArticles.slice(startIndex, endIndex);

   // Generate page numbers for pagination
   // Responsive: show fewer pages on mobile
   const getPageNumbers = () => {
      const pages: (number | 'ellipsis')[] = [];
      const maxVisible = isMobile ? 3 : 5;

      if (totalPages <= maxVisible) {
         for (let i = 1; i <= totalPages; i++) {
            pages.push(i);
         }
      } else {
         if (currentPage <= 2) {
            // Show first pages
            for (let i = 1; i <= (isMobile ? 2 : 3); i++) {
               pages.push(i);
            }
            if (!isMobile) {
               pages.push('ellipsis');
               pages.push(totalPages);
            } else {
               // On mobile, just show current and last
               if (currentPage < totalPages) {
                  pages.push('ellipsis');
                  pages.push(totalPages);
               }
            }
         } else if (currentPage >= totalPages - 1) {
            // Show last pages
            if (!isMobile) {
               pages.push(1);
               pages.push('ellipsis');
            }
            for (let i = isMobile ? totalPages - 1 : totalPages - 2; i <= totalPages; i++) {
               pages.push(i);
            }
         } else {
            // Show middle pages
            if (!isMobile) {
               pages.push(1);
               pages.push('ellipsis');
            }
            for (let i = currentPage - (isMobile ? 0 : 1); i <= currentPage + (isMobile ? 0 : 1); i++) {
               pages.push(i);
            }
            if (!isMobile) {
               pages.push('ellipsis');
               pages.push(totalPages);
            } else {
               pages.push('ellipsis');
               pages.push(totalPages);
            }
         }
      }

      return pages;
   };

   return (
      <div className="space-y-4 sm:space-y-6 md:space-y-8">
         {paginatedArticles.length > 0 ? (
            paginatedArticles.map((article) => {
               const timeAgo = formatTimeAgo(article.published_at || article.created_at);
               const categoryName = article.categories?.name || 'Umum';
               const categorySlug = article.categories?.slug || '';
               const articleUrl = `/${article.categories?.slug || 'artikel'}/${article.id}/${article.slug}`;
               const categoryUrl = categorySlug ? `/categories/${categorySlug}` : '';

               return (
                  <article key={article.id} className="group bg-white rounded-xl border border-gray-200 p-3 sm:p-4 md:p-6 hover:shadow-md transition-shadow w-full">
                     <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 md:gap-6">
                        <a href={articleUrl} className="flex-shrink-0 w-full sm:w-48 md:w-48">
                           {article.thumbnail_url ? (
                              <img
                                 src={getOptimizedImageUrl(article.thumbnail_url, 192, 128) || article.thumbnail_url}
                                 alt={article.thumbnail_alt || article.title || 'Article thumbnail'}
                                 className="w-full sm:w-48 md:w-48 h-auto sm:h-32 md:h-32 rounded-lg object-cover aspect-[16/9] sm:aspect-auto"
                                 loading="lazy"
                                 width={192}
                                 height={128}
                                 decoding="async"
                                 fetchPriority="low"
                                 sizes="(max-width: 640px) 100vw, 192px"
                              />
                           ) : (
                              <div className="w-full sm:w-48 md:w-48 h-[180px] sm:h-32 md:h-32 rounded-lg bg-gradient-to-br from-gray-400 to-gray-500 flex items-center justify-center">
                                 <svg className="w-12 h-12 text-white opacity-80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path
                                       strokeLinecap="round"
                                       strokeLinejoin="round"
                                       strokeWidth={2}
                                       d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z"
                                    ></path>
                                 </svg>
                              </div>
                           )}
                        </a>
                        <div className="flex-1 min-w-0 flex flex-col">
                           <a href={articleUrl} className="block flex-1">
                              <h3 className="text-base sm:text-lg md:text-xl font-bold text-gray-900 group-hover:text-blue-600 mb-2 leading-tight line-clamp-2 sm:line-clamp-3">{article.title}</h3>
                              <p className="text-xs sm:text-sm text-gray-600 mb-2 sm:mb-3 hidden sm:block">{truncateText(article.summary, 150)}</p>
                           </a>
                           <p className="text-xs sm:text-sm text-blue-600 font-medium mt-auto">
                              {categorySlug ? (
                                 <>
                                    <a href={categoryUrl} className="hover:underline">
                                       {categoryName}
                                    </a>
                                    {' | '}
                                    {timeAgo}
                                 </>
                              ) : (
                                 `${categoryName} | ${timeAgo}`
                              )}
                           </p>
                        </div>
                     </div>
                  </article>
               );
            })
         ) : (
            <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
               <p className="text-gray-500 text-lg">Tidak ada artikel.</p>
            </div>
         )}

         {/* Pagination */}
         {totalPages > 1 && (
            <div className="flex justify-center pt-4 sm:pt-8 w-full overflow-x-auto">
               <Pagination className="w-full max-w-full">
                  <PaginationContent className="w-full max-w-full justify-center flex-wrap">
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
                                 className="min-w-[2.25rem]"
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
