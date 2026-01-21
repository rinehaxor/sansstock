'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import ArticleBulkActions from './ArticleBulkActions';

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
      slug: string;
   };
}

interface ArticleTableProps {
   articles: string | Article[]; // JSON string or array
   onRefresh?: () => void;
}

export default function ArticleTable({ articles: articlesProp, onRefresh }: ArticleTableProps) {
   // Default refresh function if not provided
   const refresh = onRefresh || (() => window.location.reload());

   // Parse articles - memoized
   const articles: Article[] = useMemo(() => {
      try {
         if (typeof articlesProp === 'string') {
            return JSON.parse(articlesProp) || [];
         } else if (Array.isArray(articlesProp)) {
            return articlesProp;
         }
      } catch (error) {
         console.error('Error parsing articles:', error);
      }
      return [];
   }, [articlesProp]);
   const [selectedIds, setSelectedIds] = useState<number[]>([]);
   const [loadingIds, setLoadingIds] = useState<Set<number>>(new Set());

   // Helper function to get CSRF token
   const getCsrfToken = async (): Promise<string> => {
      try {
         // Try to get from localStorage first (if stored by LoginForm)
         const storedToken = localStorage.getItem('sansstocks.csrfToken');
         if (storedToken) {
            return storedToken;
         }

         // Fetch from API
         const csrfResponse = await fetch('/api/auth/csrf-token', {
            method: 'GET',
            credentials: 'include',
         });
         if (csrfResponse.ok) {
            const csrfData = await csrfResponse.json();
            const token = csrfData.csrfToken || '';
            // Store in localStorage for future use
            if (token) {
               try {
                  localStorage.setItem('sansstocks.csrfToken', token);
               } catch {
                  // Ignore storage errors
               }
            }
            return token;
         }
      } catch (csrfError) {
         console.warn('Failed to fetch CSRF token:', csrfError);
      }
      return '';
   };

   const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.checked) {
         setSelectedIds(articles.map((a) => a.id));
      } else {
         setSelectedIds([]);
      }
   };

   const handleSelectOne = (id: number, checked: boolean) => {
      if (checked) {
         setSelectedIds([...selectedIds, id]);
      } else {
         setSelectedIds(selectedIds.filter((selectedId) => selectedId !== id));
      }
   };

   const handleToggleStatus = async (articleId: number) => {
      setLoadingIds(new Set([...loadingIds, articleId]));

      try {
         // Get CSRF token
         const csrfToken = await getCsrfToken();

         const response = await fetch(`/api/articles/${articleId}/toggle-status`, {
            method: 'POST',
            headers: {
               'Content-Type': 'application/json',
               ...(csrfToken && { 'X-CSRF-Token': csrfToken }),
            },
            credentials: 'include',
         });

         const result = await response.json();

         if (!response.ok) {
            throw new Error(result.error || 'Gagal mengubah status');
         }

         toast.success('Status artikel berhasil diubah');
         refresh();
      } catch (error: any) {
         console.error('Error toggling status:', error);
         toast.error(error.message || 'Gagal mengubah status');
      } finally {
         setLoadingIds(new Set([...Array.from(loadingIds)].filter((id) => id !== articleId)));
      }
   };

   const handleDelete = async (articleId: number) => {
      if (!window.confirm('Apakah Anda yakin ingin menghapus artikel ini?')) {
         return;
      }

      setLoadingIds(new Set([...loadingIds, articleId]));

      try {
         // Get CSRF token
         const csrfToken = await getCsrfToken();

         const response = await fetch(`/api/articles/${articleId}`, {
            method: 'DELETE',
            headers: {
               ...(csrfToken && { 'X-CSRF-Token': csrfToken }),
            },
            credentials: 'include',
         });

         if (!response.ok) {
            const error = await response.json().catch(() => null);
            throw new Error(error?.error || 'Gagal menghapus artikel');
         }

         toast.success('Artikel berhasil dihapus');
         refresh();
      } catch (error: any) {
         console.error('Error deleting article:', error);
         toast.error(error.message || 'Gagal menghapus artikel');
      } finally {
         setLoadingIds(new Set([...Array.from(loadingIds)].filter((id) => id !== articleId)));
      }
   };

   const formatDate = (dateString: string | null): string => {
      if (!dateString) return '-';
      try {
         const date = new Date(dateString);
         return date.toLocaleDateString('id-ID');
      } catch {
         return dateString;
      }
   };

   const getStatusBadgeClass = (status: string): string => {
      if (status === 'published') return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
      if (status === 'draft') return 'bg-amber-50 text-amber-700 border border-amber-200';
      return 'bg-gray-50 text-gray-700 border border-gray-200';
   };

   const getArticleUrl = (article: Article): string => {
      const categorySlug = article.categories?.slug || 'uncategorized';
      return `/${categorySlug}/${article.id}/${article.slug}`;
   };

   return (
      <>
         <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden overflow-x-auto">
            <table className="w-full">
               <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/50">
                     <th className="h-14 px-6 text-left align-middle">
                        <input type="checkbox" checked={selectedIds.length === articles.length && articles.length > 0} onChange={handleSelectAll} className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500" />
                     </th>
                     <th className="h-14 px-6 text-left align-middle font-semibold text-gray-700 text-xs uppercase tracking-wider">Judul</th>
                     <th className="h-14 px-6 text-left align-middle font-semibold text-gray-700 text-xs uppercase tracking-wider">Kategori</th>
                     <th className="h-14 px-6 text-left align-middle font-semibold text-gray-700 text-xs uppercase tracking-wider">Status</th>
                     <th className="h-14 px-6 text-left align-middle font-semibold text-gray-700 text-xs uppercase tracking-wider">Views</th>
                     <th className="h-14 px-6 text-left align-middle font-semibold text-gray-700 text-xs uppercase tracking-wider">Tanggal</th>
                     <th className="h-14 px-6 text-right align-middle font-semibold text-gray-700 text-xs uppercase tracking-wider">Aksi</th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-gray-100">
                  {articles.length > 0 ? (
                     articles.map((article) => (
                        <tr key={article.id} className="hover:bg-gray-50/50 transition-colors duration-150">
                           <td className="px-6 py-5 align-middle">
                              <input type="checkbox" checked={selectedIds.includes(article.id)} onChange={(e) => handleSelectOne(article.id, e.target.checked)} className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500" />
                           </td>
                           <td className="px-6 py-5 align-middle">
                              <div className="space-y-1.5">
                                 <div className="flex items-center gap-2.5">
                                    <h3 className="font-semibold text-gray-900 text-sm leading-tight">{article.title || '-'}</h3>
                                    {article.featured && <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[10px] font-medium border border-amber-200">⭐ Featured</span>}
                                 </div>
                                 <div className="text-xs text-gray-400 font-mono">{article.slug || '-'}</div>
                                 {article.summary && <p className="text-xs text-gray-500 line-clamp-1 max-w-md">{article.summary}</p>}
                              </div>
                           </td>
                           <td className="px-6 py-5 align-middle">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-medium">{article.categories?.name || '-'}</span>
                           </td>
                           <td className="px-6 py-5 align-middle">
                              <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium ${getStatusBadgeClass(article.status || 'draft')}`}>{article.status || 'draft'}</span>
                           </td>
                           <td className="px-6 py-5 align-middle">
                              <span className="text-sm font-medium text-gray-700">{article.views_count !== undefined && article.views_count !== null ? article.views_count.toLocaleString('id-ID') : '0'}</span>
                           </td>
                           <td className="px-6 py-5 align-middle">
                              <span className="text-sm text-gray-600">{formatDate(article.published_at || article.created_at)}</span>
                           </td>
                           <td className="px-6 py-5 align-middle text-right">
                              <div className="flex items-center gap-2 justify-end">
                                 {article.status === 'published' && (
                                    <a
                                       href={getArticleUrl(article)}
                                       target="_blank"
                                       rel="noopener noreferrer"
                                       className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-purple-600 bg-purple-50 hover:bg-purple-100 hover:text-purple-700 rounded-lg border border-purple-200 transition-all duration-150"
                                       title="Lihat artikel yang dipublish"
                                    >
                                       <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                                       </svg>
                                       Lihat
                                    </a>
                                 )}
                                 <button
                                    type="button"
                                    onClick={() => handleToggleStatus(article.id)}
                                    disabled={loadingIds.has(article.id)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-green-600 bg-green-50 hover:bg-green-100 hover:text-green-700 rounded-lg border border-green-200 transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                                    title={article.status === 'published' ? 'Unpublish' : 'Publish'}
                                 >
                                    {loadingIds.has(article.id) ? (
                                       <div className="w-3.5 h-3.5 border-2 border-green-600 border-t-transparent rounded-full animate-spin"></div>
                                    ) : article.status === 'published' ? (
                                       <>
                                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                             <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"></path>
                                          </svg>
                                          Unpublish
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
                                 <a
                                    href={`/dashboard/articles/${article.id}/edit`}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-700 rounded-lg border border-blue-200 transition-all duration-150"
                                    title="Edit artikel"
                                 >
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                       <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path>
                                    </svg>
                                    Edit
                                 </a>
                                 <button
                                    type="button"
                                    onClick={() => handleDelete(article.id)}
                                    disabled={loadingIds.has(article.id)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 hover:text-red-700 rounded-lg border border-red-200 transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                                    title="Hapus artikel"
                                 >
                                    {loadingIds.has(article.id) ? (
                                       <div className="w-3.5 h-3.5 border-2 border-red-600 border-t-transparent rounded-full animate-spin"></div>
                                    ) : (
                                       <>
                                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                             <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={2}
                                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                             ></path>
                                          </svg>
                                          Hapus
                                       </>
                                    )}
                                 </button>
                              </div>
                           </td>
                        </tr>
                     ))
                  ) : (
                     <tr>
                        <td colSpan={7} className="px-6 py-12 text-center">
                           <div className="flex flex-col items-center justify-center text-gray-400">
                              <svg className="w-12 h-12 mb-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                              </svg>
                              <p className="text-sm font-medium">Belum ada artikel</p>
                              <a href="/dashboard/articles/new" className="mt-2 text-sm text-blue-600 hover:text-blue-700 font-medium">
                                 Buat artikel baru →
                              </a>
                           </div>
                        </td>
                     </tr>
                  )}
               </tbody>
            </table>
         </div>
         <ArticleBulkActions
            selectedIds={selectedIds}
            onSuccess={() => {
               setSelectedIds([]);
               refresh();
            }}
         />
      </>
   );
}
