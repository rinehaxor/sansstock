'use client';

import * as React from 'react';
import {
   Pagination,
   PaginationContent,
   PaginationEllipsis,
   PaginationItem,
   PaginationLink,
   PaginationNext,
   PaginationPrevious,
} from './ui/pagination';

interface AdminPaginationProps {
   currentPage: number;
   totalPages: number;
   baseUrl: string;
   queryParams?: Record<string, string>;
}

export default function AdminPagination({ currentPage, totalPages, baseUrl, queryParams = {} }: AdminPaginationProps) {
   if (totalPages <= 1) {
      return null;
   }

   // Build URL with query params
   const buildUrl = (page: number) => {
      const params = new URLSearchParams();
      params.set('page', page.toString());
      
      Object.entries(queryParams).forEach(([key, value]) => {
         if (value) {
            params.set(key, value);
         }
      });
      
      return `${baseUrl}?${params.toString()}`;
   };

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
      <div className="mt-8">
         <div className="flex justify-center">
            <Pagination>
               <PaginationContent>
                  <PaginationItem>
                     <PaginationPrevious
                        href={currentPage > 1 ? buildUrl(currentPage - 1) : undefined}
                        className={currentPage <= 1 ? 'pointer-events-none opacity-50' : ''}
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
                              href={buildUrl(page)}
                              isActive={currentPage === page}
                           >
                              {page}
                           </PaginationLink>
                        </PaginationItem>
                     );
                  })}

                  <PaginationItem>
                     <PaginationNext
                        href={currentPage < totalPages ? buildUrl(currentPage + 1) : undefined}
                        className={currentPage >= totalPages ? 'pointer-events-none opacity-50' : ''}
                     />
                  </PaginationItem>
               </PaginationContent>
            </Pagination>
         </div>
      </div>
   );
}

