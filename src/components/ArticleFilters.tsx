import { useState } from 'react';
import ArticleTable from './ArticleTable.tsx';
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationPrevious, PaginationNext, PaginationEllipsis } from './ui/pagination';

interface Article {
   id: number;
   title: string;
   slug: string;
   summary?: string;
   status: string;
   views_count?: number;
   published_at?: string;
   created_at: string;
   featured?: boolean;
   categories?: {
      name: string;
   };
}

interface ArticleFiltersProps {
   initialArticles: Article[];
   initialStatus: string;
   initialSearch: string;
}

export default function ArticleFilters({ initialArticles, initialStatus, initialSearch }: ArticleFiltersProps) {
   const [statusFilter, setStatusFilter] = useState(initialStatus);
   const [searchQuery, setSearchQuery] = useState(initialSearch);
   const [currentPage, setCurrentPage] = useState(1);
   const itemsPerPage = 10;

   // Filter articles client-side (instant!)
   const filteredArticles = initialArticles.filter((article) => {
      const matchesStatus = statusFilter === 'all' || article.status === statusFilter;
      const matchesSearch = !searchQuery || article.title.toLowerCase().includes(searchQuery.toLowerCase());

      return matchesStatus && matchesSearch;
   });

   // Pagination
   const totalPages = Math.ceil(filteredArticles.length / itemsPerPage);
   const startIndex = (currentPage - 1) * itemsPerPage;
   const endIndex = startIndex + itemsPerPage;
   const paginatedArticles = filteredArticles.slice(startIndex, endIndex);

   // Reset to page 1 when filter/search changes
   const handleStatusChange = (status: string) => {
      setStatusFilter(status);
      setCurrentPage(1);
   };

   const handleSearchChange = (value: string) => {
      setSearchQuery(value);
      setCurrentPage(1);
   };

   // Generate page numbers to show
   const getPageNumbers = () => {
      const pages: (number | 'ellipsis')[] = [];
      const showEllipsis = totalPages > 7;

      if (!showEllipsis) {
         // Show all pages if 7 or fewer
         for (let i = 1; i <= totalPages; i++) {
            pages.push(i);
         }
      } else {
         // Always show first page
         pages.push(1);

         if (currentPage > 3) {
            pages.push('ellipsis');
         }

         // Show current page and neighbors
         const start = Math.max(2, currentPage - 1);
         const end = Math.min(totalPages - 1, currentPage + 1);

         for (let i = start; i <= end; i++) {
            pages.push(i);
         }

         if (currentPage < totalPages - 2) {
            pages.push('ellipsis');
         }

         // Always show last page
         if (totalPages > 1) {
            pages.push(totalPages);
         }
      }

      return pages;
   };

   return (
      <>
         {/* Filter Tabs */}
         <div className="mb-6">
            <div className="bg-white/80 backdrop-blur-sm rounded-2xl border border-gray-200/50 shadow-sm p-2">
               <nav className="flex gap-2">
                  <button
                     onClick={() => handleStatusChange('all')}
                     className={`flex-1 px-6 py-3 text-sm font-semibold rounded-xl transition-all duration-200 ${
                        statusFilter === 'all' ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-md shadow-blue-500/30' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100/50'
                     }`}
                  >
                     <div className="flex items-center justify-center gap-2">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                           <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                           ></path>
                        </svg>
                        Semua Artikel
                     </div>
                  </button>
                  <button
                     onClick={() => handleStatusChange('published')}
                     className={`flex-1 px-6 py-3 text-sm font-semibold rounded-xl transition-all duration-200 ${
                        statusFilter === 'published' ? 'bg-gradient-to-r from-emerald-600 to-emerald-700 text-white shadow-md shadow-emerald-500/30' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100/50'
                     }`}
                  >
                     <div className="flex items-center justify-center gap-2">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                           <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                        </svg>
                        Published
                     </div>
                  </button>
                  <button
                     onClick={() => handleStatusChange('draft')}
                     className={`flex-1 px-6 py-3 text-sm font-semibold rounded-xl transition-all duration-200 ${
                        statusFilter === 'draft' ? 'bg-gradient-to-r from-amber-600 to-amber-700 text-white shadow-md shadow-amber-500/30' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100/50'
                     }`}
                  >
                     <div className="flex items-center justify-center gap-2">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                           <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path>
                        </svg>
                        Draft
                     </div>
                  </button>
               </nav>
            </div>
         </div>

         {/* Search Box */}
         <div className="mb-6">
            <div className="bg-white/80 backdrop-blur-sm rounded-2xl border border-gray-200/50 shadow-sm p-4">
               <div className="relative flex items-center gap-3">
                  <div className="flex-1 relative">
                     <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                           <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                        </svg>
                     </div>
                     <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => handleSearchChange(e.target.value)}
                        placeholder="Cari artikel berdasarkan judul..."
                        className="block w-full pl-11 pr-12 py-3.5 bg-gray-50/50 border border-gray-200 rounded-xl text-sm placeholder-gray-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all duration-200"
                     />
                     {searchQuery && (
                        <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                           <button type="button" onClick={() => handleSearchChange('')} className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-all" title="Clear search">
                              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"></path>
                              </svg>
                           </button>
                        </div>
                     )}
                  </div>
               </div>
            </div>
         </div>

         {/* Results Count */}
         <div className="mb-4 text-sm text-gray-600">
            Menampilkan <span className="font-semibold text-gray-900">{filteredArticles.length}</span> dari <span className="font-semibold text-gray-900">{initialArticles.length}</span> artikel
         </div>

         {/* Article Table with Paginated Results */}
         <ArticleTable articles={JSON.stringify(paginatedArticles)} onRefresh={() => window.location.reload()} />

         {/* Shadcn Pagination */}
         {totalPages > 1 && (
            <div className="mt-6">
               <Pagination>
                  <PaginationContent>
                     <PaginationItem>
                        <PaginationPrevious
                           href={currentPage > 1 ? '#' : undefined}
                           onClick={(e) => {
                              e.preventDefault();
                              if (currentPage > 1) setCurrentPage(currentPage - 1);
                           }}
                        />
                     </PaginationItem>

                     {getPageNumbers().map((pageNum, idx) => (
                        <PaginationItem key={idx}>
                           {pageNum === 'ellipsis' ? (
                              <PaginationEllipsis />
                           ) : (
                              <PaginationLink
                                 href="#"
                                 isActive={currentPage === pageNum}
                                 onClick={(e) => {
                                    e.preventDefault();
                                    setCurrentPage(pageNum);
                                 }}
                              >
                                 {pageNum}
                              </PaginationLink>
                           )}
                        </PaginationItem>
                     ))}

                     <PaginationItem>
                        <PaginationNext
                           href={currentPage < totalPages ? '#' : undefined}
                           onClick={(e) => {
                              e.preventDefault();
                              if (currentPage < totalPages) setCurrentPage(currentPage + 1);
                           }}
                        />
                     </PaginationItem>
                  </PaginationContent>
               </Pagination>
            </div>
         )}
      </>
   );
}
