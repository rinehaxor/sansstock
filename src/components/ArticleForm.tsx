import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import ArticleEditor from './ArticleEditor';
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Textarea } from './ui/textarea';
import { Label } from './ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Checkbox } from './ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from './ui/dialog';
import MediaLibrary from './MediaLibrary';
import { cn } from '../lib/utils';
import { articleSchema } from '../lib/validation';

// Form schema for react-hook-form (without transforms for validation)
const articleFormSchema = z.object({
   title: z.string().min(3, 'Judul minimal 3 karakter').max(255, 'Judul maksimal 255 karakter'),
   slug: z
      .string()
      .min(3, 'Slug minimal 3 karakter')
      .max(255, 'Slug maksimal 255 karakter')
      .regex(/^[a-z0-9-_]+$/, 'Slug hanya boleh mengandung huruf kecil, angka, tanda hubung, dan underscore'),
   summary: z.string().max(500, 'Ringkasan maksimal 500 karakter').optional().nullable(),
   meta_title: z.string().max(255, 'Meta title maksimal 255 karakter').optional().nullable(),
   meta_description: z.string().max(500, 'Meta description maksimal 500 karakter').optional().nullable(),
   meta_keywords: z.string().max(255, 'Meta keywords maksimal 255 karakter').optional().nullable(),
   content: z.string().min(10, 'Konten minimal 10 karakter'),
   thumbnail_url: z.string().url('URL thumbnail tidak valid').optional().nullable().or(z.literal('')),
   thumbnail_alt: z.string().max(255, 'Alt text maksimal 255 karakter').optional().nullable(),
   category_id: z.number().int().positive('Category harus dipilih'),
   source_id: z.number().int().positive().optional().nullable(),
   status: z.enum(['draft', 'published', 'archived'], {
      errorMap: () => ({ message: 'Status harus draft, published, atau archived' }),
   }),
   tag_ids: z.array(z.coerce.number().int().positive()).default([]),
   url_original: z.string().url('URL original tidak valid').optional().nullable().or(z.literal('')),
   featured: z.boolean(),
   source_name_manual: z.string().optional(), // For manual source input
});

type ArticleFormData = z.infer<typeof articleFormSchema>;

interface ArticleFormProps {
   mode?: 'create' | 'edit';
   articleId?: number;
   initialArticle?: {
      title: string;
      slug: string;
      summary: string | null;
      meta_title?: string | null;
      meta_description?: string | null;
      meta_keywords?: string | null;
      content: string;
      thumbnail_url: string | null;
      thumbnail_alt?: string | null;
      category_id: number;
      source_id: number | null;
      status: string;
      url_original: string | null;
      featured?: boolean;
   };
   categories: Array<{ id: number; name: string }>;
   sources: Array<{ id: number; name: string }>;
   tags: Array<{ id: number; name: string }>;
   selectedTagIds?: number[];
}

export default function ArticleForm({ mode = 'create', articleId, initialArticle, categories, sources, tags: initialTags, selectedTagIds = [] }: ArticleFormProps) {
   // State untuk menyimpan tags (termasuk yang baru dibuat)
   const [tags, setTags] = useState<Array<{ id: number; name: string }>>(initialTags);

   // Update tags when initialTags changes (e.g., after page refresh)
   useEffect(() => {
      setTags(initialTags);
   }, [initialTags]);
   const [title, setTitle] = useState(initialArticle?.title || '');
   const [slug, setSlug] = useState(initialArticle?.slug || '');
   const [summary, setSummary] = useState(initialArticle?.summary || '');
   const [metaTitle, setMetaTitle] = useState(initialArticle?.meta_title || '');
   const [metaDescription, setMetaDescription] = useState(initialArticle?.meta_description || '');
   const [metaKeywords, setMetaKeywords] = useState(initialArticle?.meta_keywords || '');
   // Ensure content is always a string, not an object
   const getInitialContent = () => {
      let initialContent = initialArticle?.content;

      if (!initialContent) {
         return '';
      }

      // Convert to string if needed
      if (typeof initialContent !== 'string') {
         if (typeof initialContent === 'object') {
            return '';
         }
         initialContent = String(initialContent);
      }

      // If content is HTML-escaped (contains &lt; instead of <), unescape it
      // This happens when content was saved with escaped HTML
      if (initialContent.includes('&lt;') || initialContent.includes('&gt;')) {
         initialContent = initialContent
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&#x27;/g, "'")
            .replace(/&#x2F;/g, '/');
      }

      return initialContent;
   };

   const [content, setContent] = useState(getInitialContent());
   const [thumbnailUrl, setThumbnailUrl] = useState(initialArticle?.thumbnail_url || '');
   const [thumbnailPreview, setThumbnailPreview] = useState(initialArticle?.thumbnail_url || '');
   const [thumbnailAlt, setThumbnailAlt] = useState(initialArticle?.thumbnail_alt || '');
   const [thumbnailDescription, setThumbnailDescription] = useState('');
   const [categoryId, setCategoryId] = useState(initialArticle?.category_id || 0);
   const [sourceId, setSourceId] = useState(initialArticle?.source_id || null);
   const [sourceInputMode, setSourceInputMode] = useState<'select' | 'manual'>('select');
   const [sourceNameManual, setSourceNameManual] = useState('');
   const [status, setStatus] = useState(initialArticle?.status || 'draft');

   // Set source name manual if editing and source exists
   useEffect(() => {
      if (mode === 'edit' && initialArticle?.source_id && sources.length > 0) {
         const source = sources.find((s) => s.id === initialArticle.source_id);
         if (source) {
            setSourceNameManual(source.name);
         }
      }
   }, [mode, initialArticle, sources]);
   const [selectedTags, setSelectedTags] = useState<number[]>(selectedTagIds);
   const [urlOriginal, setUrlOriginal] = useState(initialArticle?.url_original || '');
   const [featured, setFeatured] = useState(initialArticle?.featured || false);
   const [isSubmitting, setIsSubmitting] = useState(false);
   const [showMediaLibrary, setShowMediaLibrary] = useState(false);

   // React Hook Form setup
   const {
      register,
      handleSubmit: handleFormSubmit,
      formState: { errors },
      setValue,
      watch,
      trigger,
   } = useForm<ArticleFormData>({
      resolver: zodResolver(articleFormSchema),
      defaultValues: {
         title: initialArticle?.title || '',
         slug: initialArticle?.slug || '',
         summary: initialArticle?.summary || '',
         meta_title: initialArticle?.meta_title || '',
         meta_description: initialArticle?.meta_description || '',
         meta_keywords: initialArticle?.meta_keywords || '',
         content: getInitialContent(),
         thumbnail_url: initialArticle?.thumbnail_url || '',
         thumbnail_alt: initialArticle?.thumbnail_alt || '',
         category_id: initialArticle?.category_id || 0,
         source_id: initialArticle?.source_id || null,
         status: (initialArticle?.status as 'draft' | 'published' | 'archived') || 'draft',
         tag_ids: selectedTagIds || [],
         url_original: initialArticle?.url_original || '',
         featured: initialArticle?.featured || false,
         source_name_manual: '',
      },
      mode: 'onChange', // Validate on change for real-time feedback
   });

   // Sync form values with local state for complex fields
   useEffect(() => {
      setValue('title', title);
      setValue('slug', slug);
      setValue('summary', summary || '');
      setValue('meta_title', metaTitle || '');
      setValue('meta_description', metaDescription || '');
      setValue('meta_keywords', metaKeywords || '');
      setValue('content', content);
      setValue('thumbnail_url', thumbnailUrl || '');
      setValue('thumbnail_alt', thumbnailAlt || '');
      setValue('category_id', categoryId);
      setValue('source_id', sourceId);
      setValue('status', status as 'draft' | 'published' | 'archived');
      setValue('tag_ids', selectedTags);
      setValue('url_original', urlOriginal || '');
      setValue('featured', featured);
      setValue('source_name_manual', sourceNameManual);
   }, [title, slug, summary, metaTitle, metaDescription, metaKeywords, content, thumbnailUrl, thumbnailAlt, categoryId, sourceId, status, selectedTags, urlOriginal, featured, sourceNameManual, setValue]);

   // Auto-generate slug from title (only for create mode)
   useEffect(() => {
      if (mode === 'create') {
         const timer = setTimeout(() => {
            const generatedSlug = title
               .toLowerCase()
               .replace(/[^a-z0-9]+/g, '-')
               .replace(/(^-|-$)/g, '');
            setSlug(generatedSlug);
         }, 300);
         return () => clearTimeout(timer);
      }
   }, [title, mode]);

   // Handle thumbnail file upload
   const handleThumbnailChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      // Show preview
      const reader = new FileReader();
      reader.onload = (e) => {
         if (e.target?.result) {
            setThumbnailPreview(e.target.result as string);
         }
      };
      reader.readAsDataURL(file);

      // Upload to R2 via server
      try {
         const csrfToken = typeof window !== 'undefined' ? localStorage.getItem('sansstocks.csrfToken') : '';

         const formData = new FormData();
         formData.append('file', file);
         if (thumbnailAlt.trim()) formData.append('alt_text', thumbnailAlt.trim());
         if (thumbnailDescription.trim()) formData.append('description', thumbnailDescription.trim());

         const response = await fetch('/api/media/upload', {
            method: 'POST',
            headers: {
               ...(csrfToken && { 'X-CSRF-Token': csrfToken }),
            },
            body: formData,
            credentials: 'include',
         });

         if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Upload failed');
         }

         const result = await response.json();
         setThumbnailUrl(result.url);
         setThumbnailPreview(result.url);
      } catch (error) {
         toast.error('Error: Gagal mengupload gambar');
         e.target.value = '';
         setThumbnailUrl(initialArticle?.thumbnail_url || '');
         setThumbnailPreview(initialArticle?.thumbnail_url || '');
      }
   };

   // Listen to MediaLibrary selection to set thumbnail (with metadata auto-populate)
   useEffect(() => {
      const handler = (e: Event) => {
         const custom = e as CustomEvent<{ url: string; alt_text?: string; description?: string }>;
         const { url, alt_text, description } = custom.detail || {};
         if (!url) return;

         // Set thumbnail URL & preview
         setThumbnailUrl(url);
         setThumbnailPreview(url);

         // Auto-populate alt text & description from media library metadata
         // User can edit these to override for this specific article
         if (alt_text) setThumbnailAlt(alt_text);
         if (description) setThumbnailDescription(description);

         setShowMediaLibrary(false);

         // Show toast to inform user they can edit metadata
         if (alt_text || description) {
            toast.success('Gambar dipilih! Alt text & deskripsi sudah diisi otomatis. Anda bisa mengeditnya jika diperlukan.', {
               duration: 4000,
            });
         }
      };
      if (typeof window !== 'undefined') {
         window.addEventListener('mediaLibrarySelect', handler as EventListener);
      }
      return () => {
         if (typeof window !== 'undefined') {
            window.removeEventListener('mediaLibrarySelect', handler as EventListener);
         }
      };
   }, []);

   const handleRemoveThumbnail = () => {
      setThumbnailUrl('');
      setThumbnailPreview('');
      setThumbnailAlt('');
      setThumbnailDescription('');
   };

   const handleTagToggle = (tagId: number) => {
      setSelectedTags((prev) => (prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]));
   };

   const onSubmit = async (data: ArticleFormData): Promise<void> => {
      setIsSubmitting(true);

      // Ensure content is a string (not object or Promise)
      const contentString = typeof content === 'string' ? content : content ? String(content) : '';

      // Validate thumbnail_url - reject base64 data URIs
      // Base64 images are too large and cause 431 errors
      let finalThumbnailUrl = thumbnailUrl || null;
      if (finalThumbnailUrl && finalThumbnailUrl.startsWith('data:image')) {
         toast.error('Gambar thumbnail harus di-upload ke server. Silakan upload ulang gambar.');
         setIsSubmitting(false);
         return;
      }

      // Handle manual source input - create source if needed
      let finalSourceId = sourceId;
      if (sourceInputMode === 'manual' && sourceNameManual.trim()) {
         try {
            const sourceResponse = await fetch('/api/sources', {
               method: 'POST',
               headers: {
                  'Content-Type': 'application/json',
               },
               body: JSON.stringify({ name: sourceNameManual.trim() }),
               credentials: 'include',
            });

            if (sourceResponse.ok) {
               const sourceData = await sourceResponse.json();
               if (sourceData.data && sourceData.data.id) {
                  finalSourceId = sourceData.data.id;
                  toast.success(`Sumber "${sourceNameManual.trim()}" berhasil dibuat`);
               } else {
                  toast.error('Format response tidak valid dari server');
                  setIsSubmitting(false);
                  return;
               }
            } else {
               const errorData = await sourceResponse.json().catch(() => ({ error: 'Unknown error' }));
               toast.error(errorData.error || 'Gagal membuat sumber baru');
               setIsSubmitting(false);
               return;
            }
         } catch (error) {
            console.error('Error creating source:', error);
            toast.error('Gagal membuat sumber baru. Silakan coba lagi.');
            setIsSubmitting(false);
            return;
         }
      }

      // Sanitize slug - remove leading/trailing slashes and ensure it matches validation pattern
      const sanitizedSlug = data.slug
         .trim()
         .replace(/^\/+|\/+$/g, '')
         .replace(/[^a-z0-9-_]/g, '-')
         .replace(/-+/g, '-')
         .replace(/^-|-$/g, '');

      const submitData = {
         title: data.title,
         slug: sanitizedSlug,
         summary: data.summary || null,
         meta_title: data.meta_title || null,
         meta_description: data.meta_description || null,
         meta_keywords: data.meta_keywords || null,
         content: contentString,
         thumbnail_url: finalThumbnailUrl,
         thumbnail_alt: data.thumbnail_alt?.trim() || thumbnailAlt?.trim() || null,
         thumbnail_description: thumbnailDescription?.trim() || null,
         category_id: data.category_id,
         source_id: finalSourceId || null,
         status: data.status,
         tag_ids: data.tag_ids,
         url_original: data.url_original || null,
         featured: data.featured,
      };

      try {
         const url = mode === 'edit' && articleId ? `/api/articles/${articleId}` : '/api/articles';
         const method = mode === 'edit' ? 'PUT' : 'POST';

         const response = await fetch(url, {
            method,
            headers: {
               'Content-Type': 'application/json',
            },
            body: JSON.stringify(submitData),
            credentials: 'include',
         });

         if (response.ok) {
            const result = await response.json();
            const savedArticle = result.data;

            // Check if slug was changed due to duplication
            if (savedArticle.slug !== sanitizedSlug) {
               toast.success(`Artikel berhasil ${mode === 'edit' ? 'diperbarui' : 'dibuat'}! Slug diubah menjadi "${savedArticle.slug}" karena duplikasi.`, { duration: 5000 });
            } else {
               toast.success(mode === 'edit' ? 'Artikel berhasil diperbarui!' : 'Artikel berhasil dibuat!');
            }

            setTimeout(() => {
               window.location.href = '/dashboard/articles';
            }, 500);
         } else {
            const error = await response.json();
            toast.error(error.error || (mode === 'edit' ? 'Gagal memperbarui artikel' : 'Gagal membuat artikel'));
            setIsSubmitting(false);
         }
      } catch (error) {
         toast.error(mode === 'edit' ? 'Gagal memperbarui artikel' : 'Gagal membuat artikel');
         setIsSubmitting(false);
      }
   };

   return (
      <>
         <Card className="border-2 w-full">
            <CardHeader className="border-b bg-gradient-to-r from-blue-50 to-indigo-50">
               <CardTitle className="text-2xl font-bold text-gray-900">{mode === 'edit' ? 'Edit Artikel' : 'Buat Artikel Baru'}</CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
               <form
                  onSubmit={handleFormSubmit(onSubmit as any, (errors) => {
                     console.log('[FORM] Validation errors:', errors);
                     Object.entries(errors).forEach(([key, value]) => toast.error(`${key}: ${(value as any)?.message || 'Invalid'}`));
                  })}
               >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                     {/* Main Content - Left Column (7/12 width) */}
                     <div className="lg:col-span-7 space-y-6">
                        {/* Title */}
                        <div className="space-y-2">
                           <Label htmlFor="title">
                              Judul Artikel <span className="text-red-500">*</span>
                           </Label>
                           <Input
                              id="title"
                              type="text"
                              {...register('title')}
                              value={title}
                              onChange={(e) => {
                                 setTitle(e.target.value);
                                 trigger('title');
                              }}
                              required
                              placeholder="Masukkan judul artikel"
                              maxLength={255}
                              className={errors.title ? 'border-red-500' : ''}
                           />
                           {errors.title && <p className="text-xs text-red-500">{errors.title.message}</p>}
                           <p className="text-xs text-muted-foreground">{title.length}/255 karakter</p>
                        </div>

                        {/* Slug */}
                        <div className="space-y-2">
                           <Label htmlFor="slug">
                              Slug (URL) <span className="text-red-500">*</span>
                           </Label>
                           <Input
                              id="slug"
                              type="text"
                              {...register('slug')}
                              value={slug}
                              onChange={(e) => {
                                 // Sanitize slug input: remove leading/trailing slashes and invalid characters
                                 const value = e.target.value
                                    .replace(/^\/+|\/+$/g, '') // Remove leading/trailing slashes
                                    .toLowerCase()
                                    .replace(/[^a-z0-9-_]/g, '-') // Replace invalid chars with hyphen
                                    .replace(/-+/g, '-') // Replace multiple hyphens with single
                                    .replace(/^-|-$/g, ''); // Remove leading/trailing hyphens
                                 setSlug(value);
                                 trigger('slug');
                              }}
                              required
                              placeholder="judul-artikel-url-friendly"
                              maxLength={255}
                              pattern="[a-z0-9-_]+"
                              className={errors.slug ? 'border-red-500' : ''}
                           />
                           {errors.slug && <p className="text-xs text-red-500">{errors.slug.message}</p>}
                           <p className="text-xs text-muted-foreground">URL-friendly version dari judul. Hanya huruf kecil, angka, tanda hubung, dan underscore. {slug.length}/255 karakter</p>
                        </div>

                        {/* Summary */}
                        <div className="space-y-2">
                           <Label htmlFor="summary">Ringkasan</Label>
                           <Textarea
                              id="summary"
                              {...register('summary')}
                              value={summary}
                              onChange={(e) => {
                                 setSummary(e.target.value);
                                 trigger('summary');
                              }}
                              rows={3}
                              placeholder="Ringkasan singkat artikel (akan muncul di preview)"
                              maxLength={500}
                              className={errors.summary ? 'border-red-500' : ''}
                           />
                           {errors.summary && <p className="text-xs text-red-500">{errors.summary.message}</p>}
                           <p className="text-xs text-muted-foreground">{summary.length}/500 karakter</p>
                        </div>

                        {/* Content */}
                        <div className="space-y-2">
                           <Label htmlFor="content">
                              Konten <span className="text-red-500">*</span>
                           </Label>
                           <ArticleEditor
                              content={content}
                              onChange={(newContent) => {
                                 setContent(newContent);
                                 setValue('content', newContent);
                                 trigger('content');
                              }}
                           />
                           {errors.content && <p className="text-xs text-red-500">{errors.content.message}</p>}
                        </div>

                        {/* URL Original */}
                        <div className="space-y-2">
                           <Label htmlFor="url_original">URL Original (jika disadur)</Label>
                           <Input
                              type="url"
                              id="url_original"
                              {...register('url_original')}
                              value={urlOriginal}
                              onChange={(e) => {
                                 setUrlOriginal(e.target.value);
                                 trigger('url_original');
                              }}
                              placeholder="https://example.com/article"
                              className={errors.url_original ? 'border-red-500' : ''}
                           />
                           {errors.url_original && <p className="text-xs text-red-500">{errors.url_original.message}</p>}
                           <p className="text-xs text-muted-foreground">Sumber asli artikel jika artikel ini disadur dari sumber lain</p>
                        </div>
                     </div>

                     {/* Sidebar - Right Column (5/12 width) */}
                     <div className="lg:col-span-5 space-y-6">
                        {/* Publishing Settings */}
                        <Card className="border border-gray-200">
                           <CardHeader className="pb-3">
                              <CardTitle className="text-base font-semibold">Publishing</CardTitle>
                           </CardHeader>
                           <CardContent className="space-y-4">
                              {/* Status */}
                              <div className="space-y-2">
                                 <Label htmlFor="status">Status</Label>
                                 <Select
                                    value={status}
                                    onValueChange={(value) => {
                                       setStatus(value);
                                       setValue('status', value as 'draft' | 'published' | 'archived');
                                       trigger('status');
                                    }}
                                 >
                                    <SelectTrigger id="status" className={errors.status ? 'border-red-500' : ''}>
                                       <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                       <SelectItem value="draft">Draft</SelectItem>
                                       <SelectItem value="published">Published</SelectItem>
                                       <SelectItem value="archived">Archived</SelectItem>
                                    </SelectContent>
                                 </Select>
                                 {errors.status && <p className="text-xs text-red-500">{errors.status.message}</p>}
                              </div>

                              {/* Category */}
                              <div className="space-y-2">
                                 <Label htmlFor="category_id">
                                    Kategori <span className="text-red-500">*</span>
                                 </Label>
                                 <Select
                                    value={categoryId > 0 ? categoryId.toString() : undefined}
                                    onValueChange={(value) => {
                                       const catId = parseInt(value);
                                       setCategoryId(catId);
                                       setValue('category_id', catId);
                                       trigger('category_id');
                                    }}
                                    required
                                 >
                                    <SelectTrigger id="category_id" className={errors.category_id ? 'border-red-500' : ''}>
                                       <SelectValue placeholder="Pilih Kategori" />
                                    </SelectTrigger>
                                    <SelectContent>
                                       {categories.map((cat) => (
                                          <SelectItem key={cat.id} value={cat.id.toString()}>
                                             {cat.name}
                                          </SelectItem>
                                       ))}
                                    </SelectContent>
                                 </Select>
                                 {errors.category_id && <p className="text-xs text-red-500">{errors.category_id.message}</p>}
                              </div>

                              {/* Source */}
                              <div className="space-y-2">
                                 <Label htmlFor="source_id">Sumber</Label>

                                 {/* Toggle between select and manual input */}
                                 <div className="flex gap-2 mb-2">
                                    <Button
                                       type="button"
                                       variant={sourceInputMode === 'select' ? 'default' : 'outline'}
                                       size="sm"
                                       onClick={() => {
                                          setSourceInputMode('select');
                                          setSourceNameManual('');
                                       }}
                                       className="flex-1"
                                    >
                                       Dari Daftar
                                    </Button>
                                    <Button
                                       type="button"
                                       variant={sourceInputMode === 'manual' ? 'default' : 'outline'}
                                       size="sm"
                                       onClick={() => {
                                          setSourceInputMode('manual');
                                          setSourceId(null);
                                          // If we have a source selected, use its name as default
                                          if (sourceId && sources.length > 0) {
                                             const source = sources.find((s) => s.id === sourceId);
                                             if (source) {
                                                setSourceNameManual(source.name);
                                             }
                                          }
                                       }}
                                       className="flex-1"
                                    >
                                       Input Manual
                                    </Button>
                                 </div>

                                 {sourceInputMode === 'select' ? (
                                    <>
                                       <Select value={sourceId ? sourceId.toString() : 'none'} onValueChange={(value) => setSourceId(value === 'none' ? null : parseInt(value))}>
                                          <SelectTrigger id="source_id">
                                             <SelectValue placeholder="Pilih Sumber (Opsional)" />
                                          </SelectTrigger>
                                          <SelectContent>
                                             <SelectItem value="none">Tidak ada sumber</SelectItem>
                                             {sources.map((source) => (
                                                <SelectItem key={source.id} value={source.id.toString()}>
                                                   {source.name}
                                                </SelectItem>
                                             ))}
                                          </SelectContent>
                                       </Select>
                                       <p className="text-xs text-muted-foreground">Pilih sumber dari daftar yang sudah ada</p>
                                    </>
                                 ) : (
                                    <>
                                       <Input
                                          id="source_name_manual"
                                          type="text"
                                          {...register('source_name_manual')}
                                          value={sourceNameManual}
                                          onChange={(e) => {
                                             setSourceNameManual(e.target.value);
                                             setValue('source_name_manual', e.target.value);
                                             trigger('source_name_manual');
                                          }}
                                          placeholder="Masukkan nama sumber (contoh: Kompas, Detik, dll)"
                                          maxLength={255}
                                          className={errors.source_name_manual ? 'border-red-500' : ''}
                                       />
                                       {errors.source_name_manual && <p className="text-xs text-red-500">{errors.source_name_manual.message}</p>}
                                       <p className="text-xs text-muted-foreground">Sumber akan otomatis dibuat jika belum ada di database. {sourceNameManual.length}/255 karakter</p>
                                    </>
                                 )}
                              </div>

                              {/* Featured */}
                              <div className="flex items-center space-x-2 pt-2">
                                 <Checkbox id="featured" checked={featured} onCheckedChange={(checked) => setFeatured(checked === true)} />
                                 <Label htmlFor="featured" className="text-sm font-medium cursor-pointer">
                                    Featured Article ⭐
                                 </Label>
                              </div>
                           </CardContent>
                        </Card>

                        {/* Tags */}
                        <Card className="border border-gray-200">
                           <CardHeader className="pb-3">
                              <CardTitle className="text-base font-semibold">Tags</CardTitle>
                           </CardHeader>
                           <CardContent>
                              <div className="relative" id="tags">
                                 {/* Selected chips */}
                                 <div className="flex flex-wrap gap-2 mb-3 min-h-[2rem]">
                                    {selectedTags.map((id) => {
                                       const t = tags.find((x) => x.id === id);
                                       if (!t) return null;
                                       return (
                                          <span key={id} className="inline-flex items-center gap-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 px-2 py-1 text-xs">
                                             {t.name}
                                             <button type="button" onClick={() => handleTagToggle(id)} className="-mr-1 inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-blue-100" aria-label={`Hapus tag ${t.name}`}>
                                                ×
                                             </button>
                                          </span>
                                       );
                                    })}
                                    {selectedTags.length === 0 && <span className="text-xs text-muted-foreground">Belum ada tag</span>}
                                 </div>

                                 {/* Trigger and dropdown */}
                                 <TagMultiSelect
                                    allTags={tags}
                                    selected={selectedTags}
                                    onToggle={handleTagToggle}
                                    onTagCreated={(newTag) => {
                                       // Add new tag to tags list so it appears in dropdown
                                       setTags((prevTags) => {
                                          // Check if tag already exists to avoid duplicates
                                          if (prevTags.some((t) => t.id === newTag.id)) {
                                             return prevTags;
                                          }
                                          return [...prevTags, newTag].sort((a, b) => a.name.localeCompare(b.name));
                                       });
                                    }}
                                 />
                              </div>
                           </CardContent>
                        </Card>

                        {/* Thumbnail */}
                        <Card className="border border-gray-200">
                           <CardHeader className="pb-3">
                              <CardTitle className="text-base font-semibold">Featured Image</CardTitle>
                              <p className="text-xs text-muted-foreground mt-1">Gambar utama artikel yang akan ditampilkan di preview dan detail artikel</p>
                           </CardHeader>
                           <CardContent className="space-y-3">
                              <Input type="file" id="thumbnail_file" accept="image/jpeg,image/jpg,image/png,image/webp,image/gif" onChange={handleThumbnailChange} className="cursor-pointer text-sm" />
                              <Button type="button" variant="secondary" size="sm" onClick={() => setShowMediaLibrary(true)} className="w-full">
                                 Pilih dari Media Library
                              </Button>
                              <p className="text-xs text-muted-foreground">Max 5MB. Format: JPG, PNG, WebP, GIF</p>

                              {/* Preview */}
                              {thumbnailPreview && (
                                 <div className="space-y-2">
                                    <img src={thumbnailPreview} alt={thumbnailAlt || 'Thumbnail preview'} className="w-full h-32 object-cover rounded-lg border" />
                                    <Button type="button" variant="ghost" size="sm" onClick={handleRemoveThumbnail} className="w-full text-destructive hover:text-destructive">
                                       Hapus Gambar
                                    </Button>
                                 </div>
                              )}

                              {/* Alt Text & Deskripsi Gambar */}
                              {(thumbnailPreview || thumbnailUrl) && (
                                 <>
                                    <div className="border-t pt-3 mt-2">
                                       <p className="text-xs font-medium text-gray-700 mb-3">📝 Metadata Gambar (Penting untuk SEO & UX)</p>
                                    </div>
                                    <div className="space-y-2">
                                       <Label htmlFor="thumbnail_alt" className="text-sm font-medium">
                                          Alt Text <span className="text-red-500">*</span> <span className="text-muted-foreground text-xs font-normal">(SEO)</span>
                                       </Label>
                                       <Input
                                          id="thumbnail_alt"
                                          type="text"
                                          value={thumbnailAlt}
                                          onChange={(e) => setThumbnailAlt(e.target.value)}
                                          placeholder="Deskripsi singkat untuk SEO (mis. 'Grafik IHSG hari ini')"
                                          className="text-sm"
                                       />
                                       <p className="text-xs text-muted-foreground">Wajib diisi untuk SEO dan aksesibilitas</p>
                                    </div>
                                    <div className="space-y-2">
                                       <Label htmlFor="thumbnail_description" className="text-sm font-medium">
                                          Deskripsi Gambar <span className="text-muted-foreground text-xs font-normal">(Ditampilkan di bawah gambar)</span>
                                       </Label>
                                       <Textarea
                                          id="thumbnail_description"
                                          value={thumbnailDescription}
                                          onChange={(e) => setThumbnailDescription(e.target.value)}
                                          rows={2}
                                          placeholder="Deskripsi yang akan ditampilkan di bawah gambar artikel (opsional)"
                                          className="text-sm"
                                       />
                                       <p className="text-xs text-muted-foreground">💡 Tip: Deskripsi akan muncul di bawah gambar di artikel. Kalau kosong, Alt Text akan ditampilkan.</p>
                                    </div>
                                 </>
                              )}
                           </CardContent>
                        </Card>

                        {/* SEO Settings */}
                        <Card className="border border-gray-200">
                           <CardHeader className="pb-3">
                              <CardTitle className="text-base font-semibold">SEO Settings</CardTitle>
                           </CardHeader>
                           <CardContent className="space-y-4">
                              {/* Meta Title */}
                              <div className="space-y-2">
                                 <Label htmlFor="meta_title" className="text-sm">
                                    Meta Title
                                 </Label>
                                 <Input id="meta_title" type="text" value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} placeholder={title || 'Judul SEO'} maxLength={60} className="text-sm" />
                                 <p className="text-xs text-gray-500">{metaTitle.length || title.length}/60</p>
                              </div>

                              {/* Meta Description */}
                              <div className="space-y-2">
                                 <Label htmlFor="meta_description" className="text-sm">
                                    Meta Description
                                 </Label>
                                 <Textarea
                                    id="meta_description"
                                    value={metaDescription}
                                    onChange={(e) => setMetaDescription(e.target.value)}
                                    rows={3}
                                    placeholder="Deskripsi untuk SEO (150-160 karakter)"
                                    maxLength={160}
                                    className="text-sm"
                                 />
                                 <p className="text-xs text-gray-500">{metaDescription.length}/160</p>
                              </div>

                              {/* Meta Keywords */}
                              <div className="space-y-2">
                                 <Label htmlFor="meta_keywords" className="text-sm">
                                    Meta Keywords
                                 </Label>
                                 <Input id="meta_keywords" type="text" value={metaKeywords} onChange={(e) => setMetaKeywords(e.target.value)} placeholder="keyword1, keyword2, keyword3" maxLength={255} className="text-sm" />
                                 <p className="text-xs text-muted-foreground">Pisahkan dengan koma. {metaKeywords.length}/255 karakter</p>
                              </div>
                           </CardContent>
                        </Card>
                     </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-4 pt-6 mt-6 border-t">
                     <Button type="button" variant="outline" asChild>
                        <a href="/dashboard/articles">Batal</a>
                     </Button>
                     <Button type="submit" disabled={isSubmitting}>
                        {isSubmitting ? 'Menyimpan...' : mode === 'edit' ? 'Simpan Perubahan' : 'Simpan Artikel'}
                     </Button>
                  </div>
               </form>
            </CardContent>
         </Card>

         {/* Media Library Modal for Thumbnail selection */}
         <Dialog open={showMediaLibrary} onOpenChange={setShowMediaLibrary}>
            <DialogContent className="w-[95vw] sm:w-full max-w-4xl max-h-[90vh] overflow-y-auto p-3 sm:p-6">
               <DialogHeader>
                  <DialogTitle className="text-base sm:text-lg">Pilih Thumbnail dari Media Library</DialogTitle>
                  <DialogDescription className="text-xs sm:text-sm">Gunakan gambar yang sudah diupload atau upload baru</DialogDescription>
               </DialogHeader>
               <div className="mt-2 -mx-3 sm:-mx-6">
                  <MediaLibrary />
               </div>
               <DialogFooter className="mt-4 sm:mt-6">
                  <Button type="button" variant="outline" onClick={() => setShowMediaLibrary(false)} className="w-full sm:w-auto text-xs sm:text-sm">
                     Tutup
                  </Button>
               </DialogFooter>
            </DialogContent>
         </Dialog>
      </>
   );
}

function TagMultiSelect({ allTags, selected, onToggle, onTagCreated }: { allTags: Array<{ id: number; name: string }>; selected: number[]; onToggle: (id: number) => void; onTagCreated?: (tag: { id: number; name: string }) => void }) {
   const [open, setOpen] = useState(false);
   const [query, setQuery] = useState('');
   const [isCreatingTag, setIsCreatingTag] = useState(false);
   const [newTagName, setNewTagName] = useState('');
   const [newlyCreatedTags, setNewlyCreatedTags] = useState<Array<{ id: number; name: string }>>([]);
   const [bulkInput, setBulkInput] = useState('');
   const [isBulkCreating, setIsBulkCreating] = useState(false);

   // Combine original tags with newly created tags
   const combinedTags = [...allTags, ...newlyCreatedTags];
   // Remove duplicates by id
   const uniqueTags = combinedTags.filter((tag, index, self) => index === self.findIndex((t) => t.id === tag.id));

   const filtered = query ? uniqueTags.filter((t) => t.name.toLowerCase().includes(query.toLowerCase())) : uniqueTags;
   const queryLower = query.toLowerCase().trim();
   const tagExists = queryLower && uniqueTags.some((t) => t.name.toLowerCase() === queryLower);
   const canCreateTag = queryLower && queryLower.length >= 2 && !tagExists;

   // Bulk add tags from comma-separated input
   const handleBulkAdd = async () => {
      const names = bulkInput
         .split(',')
         .map((s) => s.trim())
         .filter((s) => s.length >= 2);
      if (names.length === 0) return;

      setIsBulkCreating(true);
      let csrfToken = '';
      try {
         const csrfRes = await fetch('/api/auth/csrf-token', { method: 'GET', credentials: 'include' });
         if (csrfRes.ok) {
            const csrfData = await csrfRes.json();
            csrfToken = csrfData.csrfToken || '';
         }
      } catch {}

      const results: Array<{ id: number; name: string }> = [];
      for (const name of names) {
         // If tag already exists locally, just select it
         const existing = uniqueTags.find((t) => t.name.toLowerCase() === name.toLowerCase());
         if (existing) {
            if (!selected.includes(existing.id)) onToggle(existing.id);
            continue;
         }
         // Create new tag
         try {
            const res = await fetch('/api/tags', {
               method: 'POST',
               headers: { 'Content-Type': 'application/json', ...(csrfToken && { 'X-CSRF-Token': csrfToken }) },
               body: JSON.stringify({ name }),
               credentials: 'include',
            });
            if (res.ok) {
               const data = await res.json();
               const newTag = data.data;
               results.push({ id: newTag.id, name: newTag.name });
               setNewlyCreatedTags((prev) => {
                  if (prev.some((t) => t.id === newTag.id)) return prev;
                  return [...prev, { id: newTag.id, name: newTag.name }];
               });
               if (onTagCreated) onTagCreated({ id: newTag.id, name: newTag.name });
               onToggle(newTag.id);
            } else {
               const err = await res.json().catch(() => ({}));
               toast.error(`Gagal membuat tag "${name}": ${err.error || 'Error'}`);
            }
         } catch {
            toast.error(`Gagal membuat tag "${name}"`);
         }
      }
      if (results.length > 0) {
         toast.success(`${results.length} tag berhasil ditambahkan!`);
      }
      setBulkInput('');
      setIsBulkCreating(false);
   };

   useEffect(() => {
      const onEsc = (e: KeyboardEvent) => {
         if (e.key === 'Escape') {
            setOpen(false);
            setQuery('');
            setNewTagName('');
         }
      };
      document.addEventListener('keydown', onEsc);
      return () => document.removeEventListener('keydown', onEsc);
   }, []);

   const handleCreateTag = async () => {
      if (!canCreateTag || isCreatingTag) return;

      setIsCreatingTag(true);
      try {
         // Get CSRF token
         let csrfToken = '';
         try {
            const csrfResponse = await fetch('/api/auth/csrf-token', {
               method: 'GET',
               credentials: 'include',
            });
            if (csrfResponse.ok) {
               const csrfData = await csrfResponse.json();
               csrfToken = csrfData.csrfToken || '';
            }
         } catch (csrfError) {
            console.warn('Failed to fetch CSRF token:', csrfError);
         }

         const response = await fetch('/api/tags', {
            method: 'POST',
            headers: {
               'Content-Type': 'application/json',
               ...(csrfToken && { 'X-CSRF-Token': csrfToken }),
            },
            body: JSON.stringify({ name: query.trim() }),
            credentials: 'include',
         });

         if (response.ok) {
            const result = await response.json();
            const newTag = result.data;
            // Add new tag to local state so it appears in the dropdown
            setNewlyCreatedTags((prev) => {
               // Check if tag already exists to avoid duplicates
               if (prev.some((t) => t.id === newTag.id)) {
                  return prev;
               }
               return [...prev, { id: newTag.id, name: newTag.name }];
            });
            // Notify parent component about new tag
            if (onTagCreated) {
               onTagCreated({ id: newTag.id, name: newTag.name });
            }
            // Add new tag to selected tags
            onToggle(newTag.id);
            // Clear query
            setQuery('');
            setNewTagName('');
            toast.success(`Tag "${newTag.name}" berhasil dibuat`);
         } else {
            const error = await response.json();
            toast.error(error.error || 'Gagal membuat tag baru');
         }
      } catch (error) {
         console.error('Error creating tag:', error);
         toast.error('Gagal membuat tag baru');
      } finally {
         setIsCreatingTag(false);
      }
   };

   return (
      <div className="relative">
         {/* Bulk input: paste multiple tags separated by commas */}
         <div className="flex gap-2 mb-2">
            <Input
               placeholder="Paste tags: saham, ihsg, bursa..."
               value={bulkInput}
               onChange={(e) => setBulkInput(e.target.value)}
               onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleBulkAdd(); } }}
               className="h-9 text-sm flex-1"
               disabled={isBulkCreating}
            />
            <button
               type="button"
               onClick={handleBulkAdd}
               disabled={isBulkCreating || bulkInput.trim().length < 2}
               className="h-9 px-3 rounded-md bg-green-600 text-white text-xs font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
            >
               {isBulkCreating ? (
                  <span className="flex items-center gap-1">
                     <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin inline-block"></span>
                     Proses...
                  </span>
               ) : '+ Tambah'}
            </button>
         </div>
         <p className="text-xs text-muted-foreground mb-2">Pisahkan dengan koma untuk tambah banyak tag sekaligus. Tekan Enter atau klik Tambah.</p>

         <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-white px-3 py-2 text-sm shadow-sm hover:border-input/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-expanded={open}
         >
            <span className={cn('truncate', selected.length ? 'text-foreground' : 'text-muted-foreground')}>{selected.length > 0 ? `${selected.length} tag dipilih` : 'Pilih tags dari daftar...'}</span>
            <svg className="h-4 w-4 opacity-70" viewBox="0 0 20 20" fill="currentColor">
               <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.24a.75.75 0 01-1.06 0L5.21 8.29a.75.75 0 01.02-1.08z" clipRule="evenodd" />
            </svg>
         </button>

         {open && (
            <div className="absolute z-50 mt-1 w-full rounded-md border border-gray-200 bg-white shadow-lg">
               <div className="p-2 border-b bg-gray-50">
                  <Input placeholder="Cari tag..." value={query} onChange={(e) => setQuery(e.target.value)} className="h-9" autoFocus />
               </div>
               <div className="max-h-56 overflow-auto py-1">
                  {filtered.length === 0 && !canCreateTag && <div className="px-3 py-2 text-sm text-muted-foreground">Tidak ada hasil</div>}
                  {filtered.map((tag) => {
                     const checked = selected.includes(tag.id);
                     return (
                        <button key={tag.id} type="button" onClick={() => onToggle(tag.id)} className={cn('flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-blue-50', checked ? 'bg-blue-50/60' : '')}>
                           <input type="checkbox" readOnly checked={checked} className="h-4 w-4 rounded border-input text-primary" />
                           <span className="truncate">{tag.name}</span>
                        </button>
                     );
                  })}
                  {canCreateTag && (
                     <button
                        type="button"
                        onClick={handleCreateTag}
                        disabled={isCreatingTag}
                        className={cn('flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-green-50 border-t border-gray-100', isCreatingTag ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer')}
                     >
                        {isCreatingTag ? (
                           <>
                              <div className="w-4 h-4 border-2 border-green-600 border-t-transparent rounded-full animate-spin"></div>
                              <span className="text-green-700">Membuat tag "{query.trim()}"...</span>
                           </>
                        ) : (
                           <>
                              <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                              </svg>
                              <span className="text-green-700 font-medium">Buat tag baru: "{query.trim()}"</span>
                           </>
                        )}
                     </button>
                  )}
               </div>
               <div className="flex items-center justify-between border-t bg-gray-50 px-2 py-2">
                  <span className="text-xs text-muted-foreground">{selected.length} dipilih</span>
                  <div className="flex gap-2">
                     <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
                        Tutup
                     </Button>
                     <Button type="button" size="sm" onClick={() => setOpen(false)}>
                        Selesai
                     </Button>
                  </div>
               </div>
            </div>
         )}
      </div>
   );
}
