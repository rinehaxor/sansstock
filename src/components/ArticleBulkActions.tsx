'use client';

import * as React from 'react';
import { useState } from 'react';
import toast from 'react-hot-toast';

interface ArticleBulkActionsProps {
   selectedIds: number[];
   onSuccess: () => void;
}

export default function ArticleBulkActions({ selectedIds, onSuccess }: ArticleBulkActionsProps) {
   const [loading, setLoading] = useState<string | null>(null);

   const handleBulkAction = async (action: string) => {
      if (selectedIds.length === 0) {
         toast.error('Pilih artikel terlebih dahulu');
         return;
      }

      const actionNames: Record<string, string> = {
         delete: 'menghapus',
         publish: 'mempublikasikan',
         unpublish: 'membatalkan publikasi',
         archive: 'mengarsipkan',
      };

      const actionName = actionNames[action] || action;
      const confirmMessage = `Apakah Anda yakin ingin ${actionName} ${selectedIds.length} artikel?`;

      if (!window.confirm(confirmMessage)) {
         return;
      }

      setLoading(action);

      try {
         // Get CSRF token
         let csrfToken = '';
         try {
            const storedToken = localStorage.getItem('sansstocks.csrfToken');
            if (storedToken) {
               csrfToken = storedToken;
            } else {
               const csrfResponse = await fetch('/api/auth/csrf-token', {
                  method: 'GET',
                  credentials: 'include',
               });
               if (csrfResponse.ok) {
                  const csrfData = await csrfResponse.json();
                  csrfToken = csrfData.csrfToken || '';
               }
            }
         } catch (csrfError) {
            console.warn('Failed to fetch CSRF token:', csrfError);
         }

         const response = await fetch('/api/articles/bulk', {
            method: 'POST',
            headers: {
               'Content-Type': 'application/json',
               ...(csrfToken && { 'X-CSRF-Token': csrfToken }),
            },
            credentials: 'include',
            body: JSON.stringify({
               action,
               articleIds: selectedIds,
            }),
         });

         const result = await response.json();

         if (!response.ok) {
            throw new Error(result.error || 'Gagal melakukan aksi');
         }

         toast.success(`Berhasil ${actionName} ${selectedIds.length} artikel`);
         onSuccess();
      } catch (error: any) {
         console.error('Error performing bulk action:', error);
         toast.error(error.message || 'Gagal melakukan aksi');
      } finally {
         setLoading(null);
      }
   };

   if (selectedIds.length === 0) {
      return null;
   }

   return (
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4 flex items-center justify-between">
         <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-blue-900">
               {selectedIds.length} artikel dipilih
            </span>
         </div>
         <div className="flex items-center gap-2">
            <button
               type="button"
               onClick={() => handleBulkAction('publish')}
               disabled={loading !== null}
               className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-green-700 bg-green-50 hover:bg-green-100 border border-green-200 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
               {loading === 'publish' ? (
                  <>
                     <div className="w-3 h-3 border-2 border-green-600 border-t-transparent rounded-full animate-spin"></div>
                     Memproses...
                  </>
               ) : (
                  <>
                     <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7"></path>
                     </svg>
                     Publish
                  </>
               )}
            </button>
            <button
               type="button"
               onClick={() => handleBulkAction('unpublish')}
               disabled={loading !== null}
               className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-yellow-700 bg-yellow-50 hover:bg-yellow-100 border border-yellow-200 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
               {loading === 'unpublish' ? (
                  <>
                     <div className="w-3 h-3 border-2 border-yellow-600 border-t-transparent rounded-full animate-spin"></div>
                     Memproses...
                  </>
               ) : (
                  <>
                     <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"></path>
                     </svg>
                     Unpublish
                  </>
               )}
            </button>
            <button
               type="button"
               onClick={() => handleBulkAction('delete')}
               disabled={loading !== null}
               className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
               {loading === 'delete' ? (
                  <>
                     <div className="w-3 h-3 border-2 border-red-600 border-t-transparent rounded-full animate-spin"></div>
                     Memproses...
                  </>
               ) : (
                  <>
                     <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                     </svg>
                     Hapus
                  </>
               )}
            </button>
         </div>
      </div>
   );
}

