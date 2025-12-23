'use client';

import * as React from 'react';
import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/Card';
import { Badge } from './ui/Badge';
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from './ui/pagination';
import { getOptimizedImageUrl } from '../lib/utils';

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

interface Category {
   id: number;
   name: string;
   slug: string;
}

interface ArticleListClientProps {
   initialArticles: string; // JSON string
   initialPage?: number;
   initialTotalPages?: number;
   initialTotalArticles?: number;
   initialSearchQuery?: string;
   initialCategoryId?: string;
   categories: string; // JSON string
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

export default function ArticleListClient({ initialArticles, initialPage = 1, initialTotalPages = 1, initialTotalArticles = 0, initialSearchQuery = '', initialCategoryId = '', categories: categoriesJson }: ArticleListClientProps) {
   // Parse data
   const articles: Article[] = useMemo(() => {
      try {
         return JSON.parse(initialArticles) || [];
      } catch {
         return [];
      }
   }, [initialArticles]);

   const categories: Category[] = useMemo(() => {
      try {
         return JSON.parse(categoriesJson) || [];
      } catch {
         return [];
      }
   }, [categoriesJson]);

   const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
   const [selectedCategoryId, setSelectedCategoryId] = useState(initialCategoryId);
   const [currentPage, setCurrentPage] = useState(initialPage);
   const [totalPages, setTotalPages] = useState(initialTotalPages);
   const [totalArticles, setTotalArticles] = useState(initialTotalArticles);
   const [loading, setLoading] = useState(false);
   const [displayArticles, setDisplayArticles] = useState(articles);

   // Fetch articles when filters change
   useEffect(() => {
      const fetchArticles = async () => {
         setLoading(true);
         try {
            const params = new URLSearchParams();
            params.set('page', currentPage.toString());
            params.set('limit', '12');
            params.set('status', 'published');

            if (searchQuery) {
               params.set('search', searchQuery);
            }
            if (selectedCategoryId) {
               params.set('category_id', selectedCategoryId);
            }

            const response = await fetch(`/api/articles?${params.toString()}`);
            if (response.ok) {
               const result = await response.json();
               const data = result.data || [];

               // Alt text will be handled by the component (using article.thumbnail_alt if available)

               setDisplayArticles(data);
               setTotalPages(result.totalPages || Math.ceil((result.total || 0) / 12));
               setTotalArticles(result.total || 0);

               // Update URL
               const url = new URL(window.location.href);
               url.searchParams.set('page', currentPage.toString());
               if (searchQuery) {
                  url.searchParams.set('search', searchQuery);
               } else {
                  url.searchParams.delete('search');
               }
               if (selectedCategoryId) {
                  url.searchParams.set('category', selectedCategoryId);
               } else {
                  url.searchParams.delete('category');
               }
               window.history.pushState({}, '', url.toString());
               // Scroll to top
               window.scrollTo({ top: 0, behavior: 'smooth' });
            }
         } catch (error) {
            console.error('Error fetching articles:', error);
         } finally {
            setLoading(false);
         }
      };

      fetchArticles();
   }, [currentPage, searchQuery, selectedCategoryId]);

   // Reset to page 1 when filter changes
   useEffect(() => {
      if (currentPage !== 1) {
         setCurrentPage(1);
      }
   }, [searchQuery, selectedCategoryId]);

   const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const formData = new FormData(e.currentTarget);
      const query = (formData.get('search') as string) || '';
      setSearchQuery(query);
   };

   const handleCategoryFilter = (categoryId: string) => {
      setSelectedCategoryId(categoryId === selectedCategoryId ? '' : categoryId);
   };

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

   const getCategoryColor = (categoryName: string): string => {
      const colors: Record<string, string> = {
         Ekonomi: 'blue',
         Saham: 'green',
         Kripto: 'purple',
         Analisis: 'orange',
         Pasar: 'indigo',
      };
      return colors[categoryName] || 'gray';
   };

   return (
      <div>
         {/* Search & Filter */}
         <div className="flex flex-col md:flex-row gap-4 items-center justify-between mb-6">
            {/* Search */}
            <form onSubmit={handleSearch} className="relative flex-1 max-w-md w-full">
               <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <circle cx="11" cy="11" r="8"></circle>
                  <path d="m21 21-4.35-4.35"></path>
               </svg>
               <input
                  type="text"
                  name="search"
                  placeholder="Cari artikel..."
                  defaultValue={searchQuery}
                  className="pl-10 pr-4 py-2 w-full border border-gray-300 rounded-lg bg-gray-50 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:bg-white transition-all duration-200"
               />
            </form>

            {/* Category Filters */}
            <div className="flex flex-wrap gap-2">
               <button
                  onClick={() => handleCategoryFilter('')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${!selectedCategoryId ? 'bg-blue-600 text-white hover:bg-blue-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
               >
                  Semua
               </button>
               {categories.map((category) => (
                  <button
                     key={category.id}
                     onClick={() => handleCategoryFilter(category.id.toString())}
                     className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${selectedCategoryId === category.id.toString() ? 'bg-blue-600 text-white hover:bg-blue-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                  >
                     {category.name}
                  </button>
               ))}
            </div>
         </div>

         {/* Results Count */}
         {(searchQuery || selectedCategoryId) && (
            <div className="mb-4 text-sm text-gray-600">
               Menampilkan {totalArticles} artikel
               {searchQuery && ` untuk "${searchQuery}"`}
               {selectedCategoryId && categories.find((c) => c.id.toString() === selectedCategoryId) && ` dalam kategori "${categories.find((c) => c.id.toString() === selectedCategoryId)?.name}"`}
            </div>
         )}

         {/* Loading State */}
         {loading && (
            <div className="text-center py-12">
               <div className="inline-block w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
               <p className="mt-4 text-gray-600">Memuat artikel...</p>
            </div>
         )}

         {/* Articles Grid */}
         {!loading && (
            <>
               {displayArticles.length > 0 ? (
                  <>
                     <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
                        {displayArticles.map((article) => {
                           const categoryColor = getCategoryColor(article.categories?.name || '');
                           const colorClasses: Record<string, string> = {
                              blue: 'from-blue-500 to-blue-600 text-blue-600',
                              green: 'from-green-500 to-green-600 text-green-600',
                              purple: 'from-purple-500 to-purple-600 text-purple-600',
                              orange: 'from-orange-500 to-orange-600 text-orange-600',
                              indigo: 'from-indigo-500 to-indigo-600 text-indigo-600',
                              gray: 'from-gray-500 to-gray-600 text-gray-600',
                           };
                           const colors = colorClasses[categoryColor] || colorClasses.gray;

                           return (
                              <Card key={article.id} className="group hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                                 <a href={`/${article.categories?.slug || 'artikel'}/${article.id}/${article.slug}`}>
                                    <div className={`aspect-video bg-gradient-to-br ${colors.split(' ')[0]} ${colors.split(' ')[1]} rounded-t-lg relative overflow-hidden`}>
                                       {article.thumbnail_url ? (
                                          <img
                                             src={getOptimizedImageUrl(article.thumbnail_url, 400, 225) || article.thumbnail_url}
                                             alt={article.thumbnail_alt || article.title || 'Article thumbnail'}
                                             className="w-full h-full object-cover"
                                             loading="lazy"
                                          />
                                       ) : (
                                          <div className="absolute inset-0 bg-black/20"></div>
                                       )}
                                       {article.categories && (
                                          <div className="absolute top-4 left-4">
                                             <Badge className={`bg-white ${colors.split(' ')[2]} hover:bg-white`}>{article.categories.name}</Badge>
                                          </div>
                                       )}
                                       <div className="absolute bottom-4 left-4 text-white">
                                          <p className="text-sm opacity-90">{formatTimeAgo(article.published_at)}</p>
                                       </div>
                                    </div>
                                 </a>
                                 <CardHeader>
                                    <CardTitle className={`group-hover:${colors.split(' ')[2]} transition-colors`}>
                                       <a href={`/${article.categories?.slug || 'artikel'}/${article.id}/${article.slug}`} className="hover:underline">
                                          {article.title}
                                       </a>
                                    </CardTitle>
                                    {article.summary && <CardDescription className="line-clamp-2">{article.summary}</CardDescription>}
                                 </CardHeader>
                                 <CardContent>
                                    <div className="flex items-center justify-between">
                                       <div className="flex items-center space-x-3">
                                          <div className="h-8 w-8 rounded-full bg-gray-200 flex items-center justify-center text-xs font-medium text-gray-600">EH</div>
                                          <div>
                                             <p className="text-sm font-medium">EmitenHub</p>
                                          </div>
                                       </div>
                                       <a href={`/${article.categories?.slug || 'artikel'}/${article.id}/${article.slug}`} className={`${colors.split(' ')[2]} hover:opacity-80 text-sm font-medium`}>
                                          Baca →
                                       </a>
                                    </div>
                                 </CardContent>
                              </Card>
                           );
                        })}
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
                  </>
               ) : (
                  <div className="text-center py-12">
                     <p className="text-gray-600 text-lg">Tidak ada artikel ditemukan.</p>
                     {(searchQuery || selectedCategoryId) && (
                        <button
                           onClick={() => {
                              setSearchQuery('');
                              setSelectedCategoryId('');
                           }}
                           className="mt-4 text-blue-600 hover:text-blue-700 font-medium"
                        >
                           Hapus filter
                        </button>
                     )}
                  </div>
               )}
            </>
         )}
      </div>
   );
}
