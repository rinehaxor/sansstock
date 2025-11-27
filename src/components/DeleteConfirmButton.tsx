import * as React from 'react';
import toast from 'react-hot-toast';
import { Trash2, Loader2 } from 'lucide-react';

import { cn } from '../lib/utils';
import {
   Dialog,
   DialogTrigger,
   DialogContent,
   DialogHeader,
   DialogTitle,
   DialogDescription,
   DialogFooter,
   DialogClose,
} from './ui/dialog';

type HttpMethod = 'DELETE' | 'POST' | 'PUT' | 'PATCH';

interface DeleteConfirmButtonProps {
   endpoint: string;
   method?: HttpMethod;
   resourceType?: string;
   resourceName?: string;
   title?: string;
   description?: string;
   triggerLabel?: string;
   triggerClassName?: string;
   confirmLabel?: string;
   successMessage?: string;
   failureMessage?: string;
   disabledReason?: string;
   body?: Record<string, unknown> | string | null;
   headers?: Record<string, string>;
   reloadOnSuccess?: boolean;
   redirectUrl?: string;
   onSuccess?: () => void;
}

export default function DeleteConfirmButton({
   endpoint,
   method = 'DELETE',
   resourceType = 'item',
   resourceName,
   title,
   description,
   triggerLabel = 'Hapus',
   triggerClassName,
   confirmLabel = 'Ya, hapus',
   successMessage = 'Data berhasil dihapus.',
   failureMessage = 'Gagal menghapus data.',
   disabledReason,
   body = null,
   headers,
   reloadOnSuccess = true,
   redirectUrl,
   onSuccess,
}: DeleteConfirmButtonProps) {
   const [open, setOpen] = React.useState(false);
   const [isSubmitting, setIsSubmitting] = React.useState(false);

   const dialogTitle =
      title ||
      `Hapus ${resourceType}${resourceName ? ` “${resourceName}”` : ''}?`;

   const dialogDescription =
      description ||
      `Tindakan ini akan menghapus ${resourceType}${resourceName ? ` “${resourceName}”` : ''} secara permanen. Proses ini tidak dapat dibatalkan.`;

   const handleConfirm = async () => {
      if (disabledReason || isSubmitting) return;

      setIsSubmitting(true);
      try {
         const fetchHeaders = new Headers(headers);

         let requestBody: BodyInit | undefined;
         if (body) {
            if (typeof body === 'string') {
               requestBody = body;
            } else {
               requestBody = JSON.stringify(body);
               if (!fetchHeaders.has('Content-Type')) {
                  fetchHeaders.set('Content-Type', 'application/json');
               }
            }
         }

         const response = await fetch(endpoint, {
            method,
            credentials: 'include',
            headers: fetchHeaders,
            body: requestBody,
         });

         if (!response.ok) {
            const errorData = await response.json().catch(() => null);
            const message =
               errorData?.error || failureMessage || 'Permintaan gagal diproses.';
            throw new Error(message);
         }

         toast.success(successMessage);
         setOpen(false);
         onSuccess?.();

         if (redirectUrl) {
            window.location.href = redirectUrl;
         } else if (reloadOnSuccess) {
            window.location.reload();
         }
      } catch (error) {
         console.error('Delete error:', error);
         toast.error(
            error instanceof Error ? error.message : failureMessage || 'Terjadi kesalahan.'
         );
      } finally {
         setIsSubmitting(false);
      }
   };

   return (
      <Dialog open={open} onOpenChange={(value) => !isSubmitting && setOpen(value)}>
         <DialogTrigger asChild>
            <button
               type="button"
               className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors duration-150 bg-red-50 text-red-600 border-red-200 hover:bg-red-100 hover:text-red-700 disabled:opacity-50 disabled:cursor-not-allowed',
                  triggerClassName
               )}
               disabled={isSubmitting}
            >
               <Trash2 className="w-3.5 h-3.5" />
               <span>{triggerLabel}</span>
            </button>
         </DialogTrigger>
         <DialogContent className="max-w-md">
            <DialogHeader>
               <DialogTitle>{dialogTitle}</DialogTitle>
               <DialogDescription>{dialogDescription}</DialogDescription>
            </DialogHeader>

            {disabledReason ? (
               <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                  {disabledReason}
               </div>
            ) : (
               <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
                  Aksi ini bersifat permanen. Pastikan Anda sudah yakin sebelum melanjutkan.
               </div>
            )}

            <DialogFooter className="gap-2">
               <DialogClose asChild>
                  <button
                     type="button"
                     className="inline-flex items-center justify-center rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50"
                     disabled={isSubmitting}
                  >
                     Batal
                  </button>
               </DialogClose>
               <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={isSubmitting || Boolean(disabledReason)}
                  className="inline-flex items-center justify-center rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50"
               >
                  {isSubmitting ? (
                     <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Menghapus...
                     </>
                  ) : (
                     confirmLabel
                  )}
               </button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}

