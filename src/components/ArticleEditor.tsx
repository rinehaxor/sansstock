import React, { useEffect, useState, useMemo } from 'react';
import { useEditor, EditorContent, EditorContext } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import { Dropcursor } from '@tiptap/extension-dropcursor';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table';
import { TableHeader } from '@tiptap/extension-table';
import { TableCell } from '@tiptap/extension-table';
import { Node as TiptapNode } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import MenuBar from './MenuBar';
import MediaLibrary from './MediaLibrary';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/Input';
import { Button } from './ui/Button';
import { Textarea } from './ui/textarea';
import { parseTradingViewEmbed, normalizeIdxTicker, type StockChartType } from '../lib/tradingview-embed';
import { StockChart } from '../lib/tiptap-stock-chart';
import TextAlign from '@tiptap/extension-text-align';

interface ArticleEditorProps {
   content: string;
   onChange: (content: string) => void;
   placeholder?: string;
   className?: string;
}

// Custom Iframe Extension for TipTap
const Iframe = TiptapNode.create({
   name: 'iframe',
   group: 'block',
   atom: true,

   addAttributes() {
      return {
         src: {
            default: null,
         },
         width: {
            default: '100%',
         },
         height: {
            default: '500',
         },
         frameborder: {
            default: '0',
         },
         allowfullscreen: {
            default: true,
         },
         title: {
            default: 'Embedded content',
         },
      };
   },

   parseHTML() {
      return [
         {
            tag: 'iframe',
         },
      ];
   },

   renderHTML({ HTMLAttributes }) {
      return ['iframe', HTMLAttributes];
   },

   addCommands() {
      return {
         setIframe:
            (options: { src: string; width?: string; height?: string; title?: string }) =>
            ({ commands }: any) => {
               return commands.insertContent({
                  type: this.name,
                  attrs: options,
               });
            },
      } as any;
   },
});

export default function ArticleEditor({ content = '', onChange, placeholder = 'Mulai menulis artikel Anda di sini...', className = '' }: ArticleEditorProps) {
   // Ensure content is always a string
   const normalizedContent = typeof content === 'string' ? content : content ? String(content) : '';
   const [showImageDialog, setShowImageDialog] = useState(false);
   const [showMediaLibrary, setShowMediaLibrary] = useState(false);
   const [isEditingImage, setIsEditingImage] = useState(false);
   const [imageUrl, setImageUrl] = useState('');
   const [imageFile, setImageFile] = useState<File | null>(null);
   const [imagePreview, setImagePreview] = useState<string>('');
   const [imageUploadMethod, setImageUploadMethod] = useState<'url' | 'file'>('url');
   const [imageAlt, setImageAlt] = useState('');
   const [imageDescription, setImageDescription] = useState('');
   const [showLinkDialog, setShowLinkDialog] = useState(false);
   const [linkUrl, setLinkUrl] = useState('');
   const [linkText, setLinkText] = useState('');
   const [showIframeDialog, setShowIframeDialog] = useState(false);
   const [iframeCode, setIframeCode] = useState('');
   const [iframeUrl, setIframeUrl] = useState('');
   const [iframeWidth, setIframeWidth] = useState('100%');
   const [iframeHeight, setIframeHeight] = useState('500');
   const [iframeTitle, setIframeTitle] = useState('Embedded content');
   const [showStockChartDialog, setShowStockChartDialog] = useState(false);
   const [stockQuery, setStockQuery] = useState('');
   const [stockChartType, setStockChartType] = useState<StockChartType>('advanced');
   const [stockSuggestions, setStockSuggestions] = useState<{ ticker: string; name: string | null }[]>([]);
   const [stockSearching, setStockSearching] = useState(false);
   const [stockError, setStockError] = useState('');

   // Ticker autocomplete for the "Chart Saham" dialog (debounced)
   useEffect(() => {
      if (!showStockChartDialog) return;
      const q = stockQuery.trim();
      if (!q) {
         setStockSuggestions([]);
         return;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => {
         setStockSearching(true);
         fetch(`/api/emiten/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
            .then((res) => (res.ok ? res.json() : { data: [] }))
            .then((json) => setStockSuggestions(Array.isArray(json.data) ? json.data : []))
            .catch(() => {})
            .finally(() => setStockSearching(false));
      }, 200);
      return () => {
         clearTimeout(timer);
         controller.abort();
      };
   }, [stockQuery, showStockChartDialog]);

   const insertStockChart = () => {
      const ticker = normalizeIdxTicker(stockQuery);
      // Only tickers present in the emiten directory can be inserted (catches typos like HEL)
      if (!ticker || !stockSuggestions.some((s) => s.ticker === ticker)) {
         setStockError('Kode saham tidak ditemukan di daftar emiten. Pilih dari saran di bawah.');
         return;
      }
      editor?.chain().focus().setStockChart({ ticker, type: stockChartType }).run();
      setShowStockChartDialog(false);
   };

   const editor = useEditor({
      immediatelyRender: false, // Required for SSR compatibility (Astro)
      extensions: [
         StarterKit.configure({
            heading: {
               levels: [1, 2, 3],
            },
            bulletList: {
               keepMarks: true,
               keepAttributes: false,
            },
            orderedList: {
               keepMarks: true,
               keepAttributes: false,
            },
         }),
         Placeholder.configure({
            placeholder,
         }),
         Iframe, // Add Iframe extension
         Table.configure({
            resizable: true,
            HTMLAttributes: {
               class: 'tiptap-table',
            },
         }),
         TableRow,
         TableHeader,
         TableCell,
         Image.configure({
            inline: false, // Images as block elements (not inline)
            allowBase64: true,
            resize: {
               enabled: true,
               directions: ['top', 'bottom', 'left', 'right'],
               minWidth: 50,
               minHeight: 50,
               alwaysPreserveAspectRatio: true,
            },
            HTMLAttributes: {
               class: 'tiptap-image',
            },
         }).extend({
            addAttributes() {
               return {
                  ...this.parent?.(),
                  alt: {
                     default: null,
                     parseHTML: (element) => element.getAttribute('alt'),
                     renderHTML: (attributes) => {
                        if (!attributes.alt) {
                           return {};
                        }
                        return {
                           alt: attributes.alt,
                        };
                     },
                  },
                  'data-align': {
                     default: null,
                     parseHTML: (element) => element.getAttribute('data-align'),
                     renderHTML: (attributes) => {
                        if (!attributes['data-align']) {
                           return {};
                        }
                        return {
                           'data-align': attributes['data-align'],
                        };
                     },
                  },
                  'data-description': {
                     default: null,
                     parseHTML: (element) => element.getAttribute('data-description'),
                     renderHTML: (attributes) => {
                        if (!attributes['data-description']) {
                           return {};
                        }
                        return {
                           'data-description': attributes['data-description'],
                        };
                     },
                  },
               };
            },
         }),
         Dropcursor.configure({
            color: '#3b82f6',
            width: 2,
         }),
         Link.configure({
            openOnClick: false,
            HTMLAttributes: {
               class: 'text-blue-600 underline hover:text-blue-800',
            },
         }),
         TextAlign.configure({
            types: ['heading', 'paragraph'],
            alignments: ['left', 'center', 'right', 'justify'],
         }),
         StockChart,
      ],
      // Don't set content here - set it in onCreate to ensure editor is ready
      content: '',
      onCreate: ({ editor }) => {
         // Editor is created, set content now
         if (normalizedContent) {
            try {
               // Use setContent to parse HTML
               editor.commands.setContent(normalizedContent, { emitUpdate: false });
            } catch (error) {
               // Silently handle error
            }
         }
      },
      editorProps: {
         attributes: {
            class: 'tiptap-content focus:outline-none min-h-[400px] p-4',
         },
         handleKeyDown: (view, event) => {
            // Image alignment keyboard shortcuts
            if ((event.altKey && event.shiftKey) || (event.metaKey && event.shiftKey)) {
               const { state } = view;
               const { selection } = state;
               const node = state.doc.nodeAt(selection.from);

               if (node?.type.name === 'image') {
                  if (event.key === 'L' || event.key === 'l') {
                     event.preventDefault();
                     const currentAlign = node.attrs['data-align'];
                     view.dispatch(
                        view.state.tr.setNodeMarkup(selection.from, undefined, {
                           ...node.attrs,
                           'data-align': currentAlign === 'left' ? null : 'left',
                        })
                     );
                     return true;
                  }
                  if (event.key === 'E' || event.key === 'e') {
                     event.preventDefault();
                     const currentAlign = node.attrs['data-align'];
                     view.dispatch(
                        view.state.tr.setNodeMarkup(selection.from, undefined, {
                           ...node.attrs,
                           'data-align': currentAlign === 'center' ? null : 'center',
                        })
                     );
                     return true;
                  }
                  if (event.key === 'R' || event.key === 'r') {
                     event.preventDefault();
                     const currentAlign = node.attrs['data-align'];
                     view.dispatch(
                        view.state.tr.setNodeMarkup(selection.from, undefined, {
                           ...node.attrs,
                           'data-align': currentAlign === 'right' ? null : 'right',
                        })
                     );
                     return true;
                  }
               }
            }
            return false;
         },
      },
      onUpdate: ({ editor }) => {
         const html = editor.getHTML();
         if (onChange) {
            onChange(html);
         }
         // Also dispatch global event for Astro script
         if (typeof window !== 'undefined') {
            window.dispatchEvent(
               new CustomEvent('articleEditorChange', {
                  detail: { content: html },
               })
            );
         }
      },
   });

   // Listen for selection from Media Library and insert into editor
   useEffect(() => {
      const handler = (e: Event) => {
         const custom = e as CustomEvent<{ url: string }>;
         const url = custom.detail?.url;
         if (!url || !editor) return;

         // If image dialog is open and we're not editing existing, insert directly
         editor.chain().focus().setImage({ src: url }).run();

         setImageUrl(url);
         setShowMediaLibrary(false);
         setShowImageDialog(false);
      };

      if (typeof window !== 'undefined') {
         window.addEventListener('mediaLibrarySelect', handler as EventListener);
      }
      return () => {
         if (typeof window !== 'undefined') {
            window.removeEventListener('mediaLibrarySelect', handler as EventListener);
         }
      };
   }, [editor]);

   // Update editor content when prop changes
   useEffect(() => {
      if (!editor) return;

      // Wait a bit to ensure editor is fully initialized
      const timer = setTimeout(() => {
         try {
            const currentContent = editor.getHTML();

            // Only update if content is actually different
            if (normalizedContent === currentContent) {
               return;
            }

            // If both are empty, skip
            if (!normalizedContent && !currentContent) return;

            // Set content - TipTap will parse HTML automatically
            if (normalizedContent) {
               editor.commands.setContent(normalizedContent, { emitUpdate: false });
            } else {
               editor.commands.clearContent(true);
            }
         } catch (error) {
            // Silently handle error
         }
      }, 300); // Wait for editor to be ready

      return () => clearTimeout(timer);
   }, [normalizedContent, editor]);

   // Add description elements below images with data-description attribute
   useEffect(() => {
      if (!editor) return;

      const addImageDescriptions = () => {
         const editorElement = editor.view.dom;
         if (!editorElement) return;

         // Find all images with data-description
         const images = editorElement.querySelectorAll('img[data-description]');

         images.forEach((img) => {
            const imgElement = img as HTMLImageElement;
            const description = imgElement.getAttribute('data-description');

            if (!description) return;

            // Check if description already exists
            const existingDesc = imgElement.nextElementSibling;
            if (existingDesc && existingDesc.classList.contains('image-description')) {
               // Update existing description
               existingDesc.textContent = description;
               return;
            }

            // Create description element
            const descElement = document.createElement('div');
            descElement.className = 'image-description';
            descElement.textContent = description;
            descElement.style.marginTop = '-1em';
            descElement.style.paddingTop = '0';
            descElement.style.paddingBottom = '0.5em';
            descElement.style.borderBottom = '1px solid #e5e7eb';
            descElement.style.fontSize = '12px';
            descElement.style.lineHeight = '1.2';
            descElement.style.color = '#6b7280';

            // Insert after image (remove any whitespace)
            const nextSibling = imgElement.nextSibling;
            if (nextSibling && nextSibling.nodeType === 3 && nextSibling.textContent?.trim() === '') {
               imgElement.parentNode?.removeChild(nextSibling);
            }
            imgElement.parentNode?.insertBefore(descElement, imgElement.nextSibling);
         });
      };

      // Run on update
      const handleUpdate = () => {
         setTimeout(addImageDescriptions, 0);
      };

      editor.on('update', handleUpdate);
      editor.on('create', handleUpdate);

      // Initial run
      setTimeout(addImageDescriptions, 100);

      return () => {
         editor.off('update', handleUpdate);
         editor.off('create', handleUpdate);
      };
   }, [editor]);

   // Memoize the provider value to avoid unnecessary re-renders
   const providerValue = useMemo(() => ({ editor }), [editor]);

   if (!editor) {
      return null;
   }

   return (
      <EditorContext.Provider value={providerValue}>
         <div className={`border border-gray-300 rounded-lg bg-white ${className}`}>
            {/* Toolbar - Using MenuBar component with useEditorState for optimized re-renders */}
            {editor && (
               <MenuBar
                  editor={editor}
                  onImageClick={() => {
                     // Check if an image is selected
                     const { state } = editor;
                     const { selection } = state;
                     const node = state.doc.nodeAt(selection.from);

                     if (node?.type.name === 'image') {
                        // Edit existing image
                        setIsEditingImage(true);
                        setImageUrl(node.attrs.src || '');
                        setImageAlt(node.attrs.alt || '');
                        setImageDescription(node.attrs['data-description'] || '');
                        setImageUploadMethod('url'); // Always show URL mode for editing
                        setShowImageDialog(true);
                     } else {
                        // Insert new image
                        setIsEditingImage(false);
                        setImageUrl('');
                        setImageAlt('');
                        setImageDescription('');
                        setImageUploadMethod('url');
                        setShowImageDialog(true);
                     }
                  }}
                  onLinkClick={() => {
                     const { from, to } = editor.state.selection;
                     const selectedText = editor.state.doc.textBetween(from, to, ' ');
                     setLinkText(selectedText);
                     if (editor.isActive('link')) {
                        const attrs = editor.getAttributes('link');
                        setLinkUrl(attrs.href || '');
                     }
                     setShowLinkDialog(true);
                  }}
                  onEmbedClick={() => {
                     // Reset iframe dialog state
                     setIframeCode('');
                     setIframeUrl('');
                     setIframeWidth('100%');
                     setIframeHeight('500');
                     setIframeTitle('Embedded content');
                     setShowIframeDialog(true);
                  }}
                  onStockChartClick={() => {
                     setStockQuery('');
                     setStockChartType('advanced');
                     setStockSuggestions([]);
                     setStockError('');
                     setShowStockChartDialog(true);
                  }}
               />
            )}

            {/* Editor Content */}
            <div className="prose-wrapper overflow-auto max-h-[600px] tiptap-editor">
               <EditorContent editor={editor} />
            </div>
         </div>

         {/* Custom Styles for Tiptap Editor */}
         <style>{`
         .tiptap-editor .ProseMirror {
            outline: none;
         }
         
         .tiptap-editor .ProseMirror h1 {
            font-size: 2em !important;
            font-weight: 700 !important;
            margin-top: 0.67em !important;
            margin-bottom: 0.67em !important;
            line-height: 1.2 !important;
         }
         
         .tiptap-editor .ProseMirror h2 {
            font-size: 1.5em !important;
            font-weight: 600 !important;
            margin-top: 0.83em !important;
            margin-bottom: 0.83em !important;
            line-height: 1.3 !important;
         }
         
         .tiptap-editor .ProseMirror h3 {
            font-size: 1.17em !important;
            font-weight: 600 !important;
            margin-top: 1em !important;
            margin-bottom: 1em !important;
            line-height: 1.4 !important;
         }
         
         .tiptap-editor .ProseMirror h4 {
            font-size: 1em !important;
            font-weight: 600 !important;
            margin-top: 1.33em !important;
            margin-bottom: 1.33em !important;
         }
         
         .tiptap-editor .ProseMirror h5 {
            font-size: 0.83em !important;
            font-weight: 600 !important;
            margin-top: 1.67em !important;
            margin-bottom: 1.67em !important;
         }
         
         .tiptap-editor .ProseMirror h6 {
            font-size: 0.67em !important;
            font-weight: 600 !important;
            margin-top: 2.33em !important;
            margin-bottom: 2.33em !important;
         }
         
         .tiptap-editor .ProseMirror p {
            margin-top: 1em !important;
            margin-bottom: 1em !important;
         }
         
         .tiptap-editor .ProseMirror p.is-editor-empty:first-child::before {
            content: attr(data-placeholder);
            float: left;
            color: #adb5bd;
            pointer-events: none;
            height: 0;
         }
         
         .tiptap-editor .ProseMirror ul,
         .tiptap-editor .ProseMirror ol {
            padding-left: 1.5rem;
            margin: 1rem 0;
         }
         
         .tiptap-editor .ProseMirror blockquote {
            border-left: 3px solid #e5e7eb;
            padding-left: 1rem;
            margin: 1rem 0;
            font-style: italic;
         }
         
         .tiptap-editor .ProseMirror code {
            background-color: #f3f4f6;
            border-radius: 0.25rem;
            padding: 0.125rem 0.25rem;
            font-size: 0.875em;
         }
         
         .tiptap-editor .ProseMirror pre {
            background-color: #1f2937;
            color: #f9fafb;
            padding: 1rem;
            border-radius: 0.5rem;
            margin: 1rem 0;
         }
         
         .tiptap-editor .ProseMirror pre code {
            background-color: transparent;
            padding: 0;
            color: inherit;
         }
         
         .tiptap-editor .ProseMirror img {
            display: block;
            max-width: 100%;
            height: auto;
            border-radius: 0.5rem;
            margin: 1rem 0;
            cursor: default;
         }
         
         .tiptap-editor .ProseMirror img[data-description] {
            margin-bottom: 0 !important;
            padding-bottom: 0 !important;
         }
         
         /* Image with description */
         .tiptap-editor .ProseMirror .image-with-description {
            display: block;
            margin: 1rem 0;
         }
         
         .tiptap-editor .ProseMirror .image-description {
            font-size: 12px !important;
            line-height: 1.2 !important;
            color: #6b7280;
            margin-top: -1em !important;
            margin-bottom: 1rem;
            padding-top: 0 !important;
            padding-bottom: 0.5em !important;
            border-bottom: 1px solid #e5e7eb;
            text-align: center;
            font-style: italic;
            display: block;
         }
         
         /* Resizable Image Handles */
         .tiptap-editor .ProseMirror [data-resize-handle] {
            position: absolute;
            background: rgba(59, 130, 246, 0.8);
            border: 1px solid rgba(255, 255, 255, 0.9);
            border-radius: 2px;
            z-index: 10;
            transition: background 0.2s;
         }
         
         .tiptap-editor .ProseMirror [data-resize-handle]:hover {
            background: rgba(59, 130, 246, 1);
         }
         
         /* Corner handles */
         .tiptap-editor .ProseMirror [data-resize-handle='top-left'],
         .tiptap-editor .ProseMirror [data-resize-handle='top-right'],
         .tiptap-editor .ProseMirror [data-resize-handle='bottom-left'],
         .tiptap-editor .ProseMirror [data-resize-handle='bottom-right'] {
            width: 8px;
            height: 8px;
         }
         
         .tiptap-editor .ProseMirror [data-resize-handle='top-left'] {
            top: -4px;
            left: -4px;
            cursor: nwse-resize;
         }
         
         .tiptap-editor .ProseMirror [data-resize-handle='top-right'] {
            top: -4px;
            right: -4px;
            cursor: nesw-resize;
         }
         
         .tiptap-editor .ProseMirror [data-resize-handle='bottom-left'] {
            bottom: -4px;
            left: -4px;
            cursor: nesw-resize;
         }
         
         .tiptap-editor .ProseMirror [data-resize-handle='bottom-right'] {
            bottom: -4px;
            right: -4px;
            cursor: nwse-resize;
         }
         
         /* Edge handles */
         .tiptap-editor .ProseMirror [data-resize-handle='top'],
         .tiptap-editor .ProseMirror [data-resize-handle='bottom'] {
            height: 6px;
            left: 8px;
            right: 8px;
         }
         
         .tiptap-editor .ProseMirror [data-resize-handle='top'] {
            top: -3px;
            cursor: ns-resize;
         }
         
         .tiptap-editor .ProseMirror [data-resize-handle='bottom'] {
            bottom: -3px;
            cursor: ns-resize;
         }
         
         .tiptap-editor .ProseMirror [data-resize-handle='left'],
         .tiptap-editor .ProseMirror [data-resize-handle='right'] {
            width: 6px;
            top: 8px;
            bottom: 8px;
         }
         
         .tiptap-editor .ProseMirror [data-resize-handle='left'] {
            left: -3px;
            cursor: ew-resize;
         }
         
         .tiptap-editor .ProseMirror [data-resize-handle='right'] {
            right: -3px;
            cursor: ew-resize;
         }
         
         .tiptap-editor .ProseMirror [data-resize-state="true"] [data-resize-wrapper] {
            outline: 1px solid rgba(59, 130, 246, 0.5);
            border-radius: 0.5rem;
         }
         
         .tiptap-editor .ProseMirror [data-resize-wrapper] {
            position: relative;
            display: inline-block;
            max-width: 100%;
         }
         
         /* Apply data-align to wrapper via JavaScript will handle this, but CSS backup */
         .tiptap-editor .ProseMirror [data-resize-wrapper][data-align="left"],
         .tiptap-editor .ProseMirror [data-resize-wrapper]:has(img[data-align="left"]) {
            float: left !important;
            clear: left !important;
            margin-right: 1rem !important;
            margin-bottom: 1rem !important;
            margin-left: 0 !important;
         }
         
         .tiptap-editor .ProseMirror [data-resize-wrapper][data-align="right"],
         .tiptap-editor .ProseMirror [data-resize-wrapper]:has(img[data-align="right"]) {
            float: right !important;
            clear: right !important;
            margin-left: 1rem !important;
            margin-bottom: 1rem !important;
            margin-right: 0 !important;
         }
         
         .tiptap-editor .ProseMirror [data-resize-wrapper][data-align="center"],
         .tiptap-editor .ProseMirror [data-resize-wrapper]:has(img[data-align="center"]) {
            float: none !important;
            display: block !important;
            margin-left: auto !important;
            margin-right: auto !important;
         }
         
         /* Image Alignment Styles */
         .tiptap-editor .ProseMirror img[data-align="left"] {
            float: left !important;
            margin-right: 1rem !important;
            margin-bottom: 1rem !important;
            margin-left: 0 !important;
            clear: left !important;
         }
         
         .tiptap-editor .ProseMirror img[data-align="center"] {
            display: block !important;
            margin-left: auto !important;
            margin-right: auto !important;
            float: none !important;
            clear: none !important;
         }
         
         .tiptap-editor .ProseMirror img[data-align="right"] {
            float: right !important;
            margin-left: 1rem !important;
            margin-bottom: 1rem !important;
            margin-right: 0 !important;
            clear: right !important;
         }
         
         .tiptap-editor .ProseMirror img:not([data-align]) {
            display: block !important;
            float: none !important;
            margin-left: auto !important;
            margin-right: auto !important;
         }
         
         /* Ensure wrapper respects float for alignment */
         .tiptap-editor .ProseMirror [data-resize-wrapper] {
            display: inline-block !important;
            position: relative !important;
         }
         
         /* Float the wrapper itself for alignment */
         .tiptap-editor .ProseMirror [data-resize-wrapper]:has(img[data-align="left"]) {
            float: left !important;
            clear: left !important;
            margin-right: 1rem !important;
            margin-bottom: 1rem !important;
            margin-left: 0 !important;
         }
         
         .tiptap-editor .ProseMirror [data-resize-wrapper]:has(img[data-align="right"]) {
            float: right !important;
            clear: right !important;
            margin-left: 1rem !important;
            margin-bottom: 1rem !important;
            margin-right: 0 !important;
         }
         
         .tiptap-editor .ProseMirror [data-resize-wrapper]:has(img[data-align="center"]) {
            float: none !important;
            display: block !important;
            margin-left: auto !important;
            margin-right: auto !important;
         }
         
         .tiptap-editor .ProseMirror [data-resize-wrapper] img[data-align="left"] {
            float: left !important;
            display: block !important;
            margin: 0 !important;
         }
         
         .tiptap-editor .ProseMirror [data-resize-wrapper] img[data-align="right"] {
            float: right !important;
            display: block !important;
            margin: 0 !important;
         }
         
         .tiptap-editor .ProseMirror [data-resize-wrapper] img[data-align="center"] {
            float: none !important;
            display: block !important;
            margin-left: auto !important;
            margin-right: auto !important;
         }
         
         /* Fix parent container for float alignment - use clearfix technique */
         .tiptap-editor .ProseMirror p:has([data-resize-wrapper]:has(img[data-align="right"])),
         .tiptap-editor .ProseMirror p:has(img[data-align="right"]),
         .tiptap-editor .ProseMirror div:has([data-resize-wrapper]:has(img[data-align="right"])),
         .tiptap-editor .ProseMirror div:has(img[data-align="right"]) {
            display: block !important;
            width: 100% !important;
            overflow: hidden !important;
            clear: both !important;
         }
         
         .tiptap-editor .ProseMirror p:has([data-resize-wrapper]:has(img[data-align="left"])),
         .tiptap-editor .ProseMirror p:has(img[data-align="left"]),
         .tiptap-editor .ProseMirror div:has([data-resize-wrapper]:has(img[data-align="left"])),
         .tiptap-editor .ProseMirror div:has(img[data-align="left"]) {
            display: block !important;
            width: 100% !important;
            overflow: hidden !important;
            clear: both !important;
         }
         
         .tiptap-editor .ProseMirror a {
            color: #2563eb;
            text-decoration: underline;
         }
         
         .tiptap-editor .ProseMirror a:hover {
            color: #1d4ed8;
         }
         
         /* Iframe Styles */
         .tiptap-editor .ProseMirror iframe {
            display: block;
            margin: 1rem 0;
            border-radius: 0.5rem;
            max-width: 100%;
         }
         
         .tiptap-editor .ProseMirror iframe:focus {
            outline: 2px solid #3b82f6;
            outline-offset: 2px;
         }

         /* Chart Saham block preview */
         .tiptap-editor .ProseMirror .stock-chart-editor-preview {
            margin: 1rem 0;
            border: 1px solid #e5e7eb;
            border-radius: 0.5rem;
            overflow: hidden;
            background: #f9fafb;
         }
         .tiptap-editor .ProseMirror .stock-chart-editor-preview iframe {
            margin: 0;
            border-radius: 0;
         }
         .tiptap-editor .ProseMirror .stock-chart-editor-label {
            padding: 0.5rem 0.75rem;
            font-size: 0.8125rem;
            font-weight: 600;
            color: #1f2937;
            border-bottom: 1px solid #e5e7eb;
         }
         .tiptap-editor .ProseMirror .stock-chart-editor-preview.ProseMirror-selectednode {
            outline: 2px solid #3b82f6;
            outline-offset: 2px;
         }
                
          /* Table Styles */
          .tiptap-editor .ProseMirror table {
             border-collapse: collapse;
             table-layout: fixed;
             width: 100%;
             margin: 1rem 0;
             overflow: hidden;
             border: 1px solid #d1d5db;
             border-radius: 0.5rem;
          }
          
          .tiptap-editor .ProseMirror table td,
          .tiptap-editor .ProseMirror table th {
             min-width: 1em;
             border: 1px solid #d1d5db;
             padding: 0.5rem 0.75rem;
             vertical-align: top;
             box-sizing: border-box;
             position: relative;
          }
          
          .tiptap-editor .ProseMirror table th {
             font-weight: 600;
             text-align: left;
             background-color: #f9fafb;
          }
          
          .tiptap-editor .ProseMirror table .selectedCell {
             background-color: #dbeafe;
          }
          
          .tiptap-editor .ProseMirror table p {
             margin: 0;
          }

       `}</style>

         {/* Image Insert Dialog */}
         <Dialog
            open={showImageDialog}
            onOpenChange={(open) => {
               setShowImageDialog(open);
               if (!open) {
                  // Reset state when dialog closes
                  setImageUrl('');
                  setImageFile(null);
                  setImagePreview('');
                  setImageAlt('');
                  setImageDescription('');
                  setImageUploadMethod('url');
                  setIsEditingImage(false);
               }
            }}
         >
            <DialogContent>
               <DialogHeader>
                  <DialogTitle>{isEditingImage ? 'Edit Image' : 'Insert Image'}</DialogTitle>
                  <DialogDescription>{isEditingImage ? 'Edit image URL and alt text' : 'Upload an image file or enter an image URL'}</DialogDescription>
               </DialogHeader>
               <div className="space-y-4 py-4">
                  {/* Upload Method Toggle - Hide when editing */}
                  {!isEditingImage && (
                     <div className="flex gap-2 border-b border-gray-200 pb-3">
                        <button
                           type="button"
                           onClick={() => setImageUploadMethod('url')}
                           className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${imageUploadMethod === 'url' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                           From URL
                        </button>
                        <button
                           type="button"
                           onClick={() => setImageUploadMethod('file')}
                           className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${imageUploadMethod === 'file' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                           Upload File
                        </button>
                        <button type="button" onClick={() => setShowMediaLibrary(true)} className="flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors bg-indigo-100 text-indigo-700 hover:bg-indigo-200">
                           Pilih dari Media Library
                        </button>
                     </div>
                  )}

                  {(!isEditingImage && imageUploadMethod === 'url') || isEditingImage ? (
                     <div className="space-y-4">
                        <div>
                           <label className="block text-sm font-medium text-gray-700 mb-2">Image URL</label>
                           <Input type="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://example.com/image.jpg" autoFocus />
                           {imageUrl && (
                              <div className="mt-3">
                                 <img
                                    src={imageUrl}
                                    alt="Preview"
                                    className="max-w-full h-40 object-contain border border-gray-200 rounded-lg"
                                    onError={(e) => {
                                       (e.target as HTMLImageElement).style.display = 'none';
                                    }}
                                 />
                              </div>
                           )}
                        </div>
                        <div>
                           <label className="block text-sm font-medium text-gray-700 mb-2">
                              Deskripsi Gambar (Alt Text) <span className="text-xs text-gray-500 font-normal">(Opsional)</span>
                           </label>
                           <Input type="text" value={imageAlt} onChange={(e) => setImageAlt(e.target.value)} placeholder="Contoh: Grafik pertumbuhan ekonomi Q4 2024" className="text-sm" />
                           <p className="text-xs text-gray-500 mt-1">Jelaskan gambar untuk aksesibilitas dan SEO</p>
                        </div>
                        <div>
                           <label className="block text-sm font-medium text-gray-700 mb-2">
                              Deskripsi Gambar <span className="text-xs text-gray-500 font-normal">(Opsional)</span>
                           </label>
                           <Input type="text" value={imageDescription} onChange={(e) => setImageDescription(e.target.value)} placeholder="Deskripsi yang akan ditampilkan di bawah gambar" className="text-sm" />
                           <p className="text-xs text-gray-500 mt-1">Deskripsi akan ditampilkan di bawah gambar dengan teks kecil</p>
                        </div>
                     </div>
                  ) : (
                     <div className="space-y-4">
                        <div>
                           <label className="block text-sm font-medium text-gray-700 mb-2">Select Image File</label>
                           <div className="space-y-3">
                              <Input
                                 type="file"
                                 accept="image/*"
                                 onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                       setImageFile(file);
                                       // Create preview
                                       const reader = new FileReader();
                                       reader.onloadend = () => {
                                          setImagePreview(reader.result as string);
                                       };
                                       reader.readAsDataURL(file);
                                    }
                                 }}
                                 className="cursor-pointer"
                              />
                              {imagePreview && (
                                 <div className="mt-3">
                                    <img src={imagePreview} alt="Preview" className="max-w-full h-40 object-contain border border-gray-200 rounded-lg" />
                                    <p className="text-xs text-gray-500 mt-2">
                                       File: {imageFile?.name} ({(imageFile?.size || 0) / 1024} KB)
                                    </p>
                                 </div>
                              )}
                           </div>
                        </div>
                        <div>
                           <label className="block text-sm font-medium text-gray-700 mb-2">
                              Deskripsi Gambar (Alt Text) <span className="text-xs text-gray-500 font-normal">(Opsional)</span>
                           </label>
                           <Input type="text" value={imageAlt} onChange={(e) => setImageAlt(e.target.value)} placeholder="Contoh: Grafik pertumbuhan ekonomi Q4 2024" className="text-sm" />
                           <p className="text-xs text-gray-500 mt-1">Jelaskan gambar untuk aksesibilitas dan SEO</p>
                        </div>
                        <div>
                           <label className="block text-sm font-medium text-gray-700 mb-2">
                              Deskripsi Gambar <span className="text-xs text-gray-500 font-normal">(Opsional)</span>
                           </label>
                           <Input type="text" value={imageDescription} onChange={(e) => setImageDescription(e.target.value)} placeholder="Deskripsi yang akan ditampilkan di bawah gambar" className="text-sm" />
                           <p className="text-xs text-gray-500 mt-1">Deskripsi akan ditampilkan di bawah gambar dengan teks kecil</p>
                        </div>
                     </div>
                  )}
               </div>
               <DialogFooter>
                  <Button
                     type="button"
                     variant="outline"
                     onClick={() => {
                        setShowImageDialog(false);
                        setImageUrl('');
                        setImageFile(null);
                        setImagePreview('');
                        setImageAlt('');
                        setImageDescription('');
                        setImageUploadMethod('url');
                     }}
                  >
                     Cancel
                  </Button>
                  <Button
                     type="button"
                     onClick={async () => {
                        if (isEditingImage) {
                           // Update existing image attributes
                           editor
                              .chain()
                              .focus()
                              .updateAttributes('image', {
                                 src: imageUrl,
                                 alt: imageAlt || undefined,
                                 'data-description': imageDescription || undefined,
                              } as any)
                              .run();
                           setShowImageDialog(false);
                           setImageUrl('');
                           setImageAlt('');
                           setImageDescription('');
                           setIsEditingImage(false);
                        } else if (imageUploadMethod === 'url' && imageUrl.trim()) {
                           // Insert new image from URL
                           editor
                              .chain()
                              .focus()
                              .setImage({
                                 src: imageUrl,
                                 alt: imageAlt || undefined,
                              } as any)
                              .run();
                           // Update description attribute separately after a short delay
                           if (imageDescription) {
                              setTimeout(() => {
                                 const { state } = editor;
                                 const { selection } = state;
                                 const node = state.doc.nodeAt(selection.from);
                                 if (node?.type.name === 'image') {
                                    editor
                                       .chain()
                                       .focus()
                                       .updateAttributes('image', {
                                          'data-description': imageDescription,
                                       } as any)
                                       .run();
                                 }
                              }, 10);
                           }
                           setShowImageDialog(false);
                           setImageUrl('');
                           setImageAlt('');
                           setImageDescription('');
                        } else if (imageUploadMethod === 'file' && imageFile) {
                           // Upload file to R2 via server
                           try {
                              const uploadButton = document.querySelector('[data-upload-button]') as HTMLButtonElement;
                              if (uploadButton) {
                                 uploadButton.disabled = true;
                                 uploadButton.textContent = 'Uploading...';
                              }

                              const csrfToken = typeof window !== 'undefined' ? localStorage.getItem('sansstocks.csrfToken') : '';

                              const formData = new FormData();
                              formData.append('file', imageFile);
                              if (imageAlt) formData.append('alt_text', imageAlt);
                              if (imageDescription) formData.append('description', imageDescription);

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
                              const publicUrl = result.url;

                              // Insert image with R2 URL
                              editor
                                 .chain()
                                 .focus()
                                 .setImage({
                                    src: publicUrl,
                                    alt: imageAlt || undefined,
                                 } as any)
                                 .run();

                              // Update description attribute if provided
                              if (imageDescription) {
                                 setTimeout(() => {
                                    const { state } = editor;
                                    const { selection } = state;
                                    const node = state.doc.nodeAt(selection.from);
                                    if (node?.type.name === 'image') {
                                       editor
                                          .chain()
                                          .focus()
                                          .updateAttributes('image', {
                                             'data-description': imageDescription,
                                          } as any)
                                          .run();
                                    }
                                 }, 10);
                              }

                              setShowImageDialog(false);
                              setImageFile(null);
                              setImagePreview('');
                              setImageAlt('');
                              setImageDescription('');

                              console.log('[EDITOR] Image uploaded to R2:', publicUrl);
                           } catch (error) {
                              console.error('[EDITOR] Upload failed:', error);
                              alert(error instanceof Error ? error.message : 'Failed to upload image');

                              // Reset button state
                              const uploadButton = document.querySelector('[data-upload-button]') as HTMLButtonElement;
                              if (uploadButton) {
                                 uploadButton.disabled = false;
                                 uploadButton.textContent = 'Insert';
                              }
                           }
                        }
                     }}
                     disabled={isEditingImage ? !imageUrl.trim() : (imageUploadMethod === 'url' && !imageUrl.trim()) || (imageUploadMethod === 'file' && !imageFile)}
                     data-upload-button
                  >
                     {isEditingImage ? 'Update' : 'Insert'}
                  </Button>
               </DialogFooter>
            </DialogContent>
         </Dialog>

         {/* Media Library Modal for picking existing images or uploading */}
         <Dialog open={showMediaLibrary} onOpenChange={setShowMediaLibrary}>
            <DialogContent className="max-w-5xl">
               <DialogHeader>
                  <DialogTitle>Pilih Gambar dari Media Library</DialogTitle>
                  <DialogDescription>Gunakan gambar yang sudah diupload atau upload baru</DialogDescription>
               </DialogHeader>
               <div className="mt-2">
                  <MediaLibrary />
               </div>
               <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setShowMediaLibrary(false)}>
                     Tutup
                  </Button>
               </DialogFooter>
            </DialogContent>
         </Dialog>

         {/* Link Insert Dialog */}
         <Dialog open={showLinkDialog} onOpenChange={setShowLinkDialog}>
            <DialogContent>
               <DialogHeader>
                  <DialogTitle>{editor.isActive('link') ? 'Edit Link' : 'Insert Link'}</DialogTitle>
                  <DialogDescription>Add a link to selected text or insert a new link</DialogDescription>
               </DialogHeader>
               <div className="space-y-4 py-4">
                  <div>
                     <label className="block text-sm font-medium text-gray-700 mb-2">Link URL</label>
                     <Input type="url" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://example.com" autoFocus />
                  </div>
                  <div>
                     <label className="block text-sm font-medium text-gray-700 mb-2">Link Text (optional)</label>
                     <Input type="text" value={linkText} onChange={(e) => setLinkText(e.target.value)} placeholder="Link text" />
                  </div>
               </div>
               <DialogFooter>
                  <Button
                     type="button"
                     variant="outline"
                     onClick={() => {
                        if (editor.isActive('link')) {
                           editor.chain().focus().unsetLink().run();
                        }
                        setShowLinkDialog(false);
                        setLinkUrl('');
                        setLinkText('');
                     }}
                  >
                     {editor.isActive('link') ? 'Remove Link' : 'Cancel'}
                  </Button>
                  <Button
                     type="button"
                     onClick={() => {
                        if (linkUrl.trim()) {
                           if (linkText.trim()) {
                              // Replace selected text with link
                              editor.chain().focus().insertContent(`<a href="${linkUrl}">${linkText}</a>`).run();
                           } else {
                              // Apply link to selected text
                              editor.chain().focus().setLink({ href: linkUrl }).run();
                           }
                           setShowLinkDialog(false);
                           setLinkUrl('');
                           setLinkText('');
                        }
                     }}
                  >
                     {editor.isActive('link') ? 'Update' : 'Insert'}
                  </Button>
               </DialogFooter>
            </DialogContent>
         </Dialog>

         {/* Iframe/Embed Insert Dialog */}
         <Dialog open={showIframeDialog} onOpenChange={setShowIframeDialog}>
            <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
               <DialogHeader>
                  <DialogTitle>Insert Embed (iframe)</DialogTitle>
                  <DialogDescription>Paste embed code from TradingView, YouTube, or other platforms</DialogDescription>
               </DialogHeader>
               <div className="space-y-4 py-4">
                  {/* Paste Embed Code */}
                  <div>
                     <label className="block text-sm font-medium text-gray-700 mb-2">Paste Embed Code (iframe or script)</label>
                     <Textarea
                        value={iframeCode}
                        onChange={(e) => {
                           const code = e.target.value;
                           setIframeCode(code);

                           // TradingView snippets (legacy <script> JSON or the newer <tv-*> web
                           // component) are converted to an iframe URL, since articles can't keep scripts
                           const tradingView = parseTradingViewEmbed(code);
                           if (tradingView) {
                              setIframeUrl(tradingView.url);
                              setIframeWidth('100%');
                              setIframeHeight(tradingView.height);
                              setIframeTitle(tradingView.title);
                              return;
                           }

                           // Try to extract iframe attributes from pasted code
                           const srcMatch = code.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i) || code.match(/src=["']([^"']+)["']/);
                           const widthMatch = code.match(/width=["']?([^"'\s>]+)["']?/);
                           const heightMatch = code.match(/height=["']?([^"'\s>]+)["']?/);
                           const titleMatch = code.match(/title=["']([^"']+)["']/);

                           // Standard iframe extraction
                           // A script file is never a valid iframe page (that was how a pasted widget
                           // <script src="...js"> used to end up embedded as raw JavaScript)
                           if (srcMatch && !/\.m?js(\?|#|$)/i.test(srcMatch[1])) setIframeUrl(srcMatch[1]);
                           if (widthMatch) setIframeWidth(widthMatch[1]);
                           if (heightMatch) setIframeHeight(heightMatch[1]);
                           if (titleMatch) setIframeTitle(titleMatch[1]);
                        }}
                        rows={3}
                        placeholder='<iframe src="https://..." width="100%" height="500"></iframe>'
                        className="font-mono text-sm"
                     />
                     <p className="text-xs text-gray-500 mt-1">Paste kode embed dari TradingView (format iframe, script lama, maupun &lt;tv-advanced-chart&gt; terbaru) atau platform lain</p>
                  </div>

                  <div className="border-t pt-4">
                     <p className="text-sm font-medium text-gray-700 mb-3">Atau isi manual:</p>

                     {/* Manual URL Input */}
                     <div className="space-y-3">
                        <div>
                           <label className="block text-sm font-medium text-gray-700 mb-2">Iframe URL</label>
                           <Input type="url" value={iframeUrl} onChange={(e) => setIframeUrl(e.target.value)} placeholder="https://www.tradingview.com/..." />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                           <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">Width</label>
                              <Input type="text" value={iframeWidth} onChange={(e) => setIframeWidth(e.target.value)} placeholder="100%" />
                           </div>
                           <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">Height (px)</label>
                              <Input type="text" value={iframeHeight} onChange={(e) => setIframeHeight(e.target.value)} placeholder="500" />
                           </div>
                        </div>

                        <div>
                           <label className="block text-sm font-medium text-gray-700 mb-2">Title (for accessibility)</label>
                           <Input type="text" value={iframeTitle} onChange={(e) => setIframeTitle(e.target.value)} placeholder="TradingView Chart" />
                        </div>
                     </div>
                  </div>

                  {/* Preview */}
                  {iframeUrl && (
                     <div className="border-t pt-4">
                        <p className="text-sm font-medium text-gray-700 mb-2">Preview:</p>
                        <div className="border rounded-lg p-2 bg-gray-50 max-h-[300px] overflow-hidden">
                           <iframe src={iframeUrl} width="100%" height="280" title={iframeTitle} frameBorder="0" allowFullScreen className="w-full" />
                        </div>
                        <p className="text-xs text-gray-500 mt-1">Preview mungkin tidak sempurna, chart akan tampil penuh di artikel</p>
                     </div>
                  )}
               </div>
               <DialogFooter>
                  <Button
                     type="button"
                     variant="outline"
                     onClick={() => {
                        setShowIframeDialog(false);
                        setIframeCode('');
                        setIframeUrl('');
                        setIframeWidth('100%');
                        setIframeHeight('500');
                        setIframeTitle('Embedded content');
                     }}
                  >
                     Cancel
                  </Button>
                  <Button
                     type="button"
                     onClick={() => {
                        if (iframeUrl.trim()) {
                           // Insert iframe using insertContent
                           (editor as any)
                              .chain()
                              .focus()
                              .insertContent({
                                 type: 'iframe',
                                 attrs: {
                                    src: iframeUrl,
                                    width: iframeWidth,
                                    height: iframeHeight,
                                    title: iframeTitle,
                                 },
                              })
                              .run();
                           setShowIframeDialog(false);
                           setIframeCode('');
                           setIframeUrl('');
                           setIframeWidth('100%');
                           setIframeHeight('500');
                           setIframeTitle('Embedded content');
                        }
                     }}
                     disabled={!iframeUrl.trim()}
                  >
                     Insert Embed
                  </Button>
               </DialogFooter>
            </DialogContent>
         </Dialog>

         {/* Chart Saham Dialog: cukup kode saham IDX */}
         <Dialog open={showStockChartDialog} onOpenChange={setShowStockChartDialog}>
            <DialogContent className="sm:max-w-[480px]">
               <DialogHeader>
                  <DialogTitle>Sisipkan Chart Saham</DialogTitle>
                  <DialogDescription>Ketik kode saham IDX, misalnya HEAL atau BBCA. Chart TradingView dibuat otomatis.</DialogDescription>
               </DialogHeader>
               <div className="space-y-4 py-2">
                  <div>
                     <label htmlFor="stock-chart-ticker" className="block text-sm font-medium text-gray-700 mb-2">Kode saham</label>
                     <Input
                        id="stock-chart-ticker"
                        value={stockQuery}
                        autoFocus
                        autoComplete="off"
                        placeholder="HEAL"
                        onChange={(e) => {
                           setStockQuery(e.target.value.toUpperCase());
                           setStockError('');
                        }}
                        onKeyDown={(e) => {
                           if (e.key === 'Enter') {
                              e.preventDefault();
                              insertStockChart();
                           }
                        }}
                     />
                     {stockSearching && <p className="text-xs text-gray-400 mt-1">Mencari…</p>}
                     {stockSuggestions.length > 0 && (
                        <ul className="mt-2 border border-gray-200 rounded-md divide-y divide-gray-100 max-h-56 overflow-auto">
                           {stockSuggestions.map((s) => (
                              <li key={s.ticker}>
                                 <button
                                    type="button"
                                    onClick={() => {
                                       setStockQuery(s.ticker);
                                       setStockError('');
                                    }}
                                    className={`w-full text-left px-3 py-2 text-sm hover:bg-blue-50 ${stockQuery.trim() === s.ticker ? 'bg-blue-50' : ''}`}
                                 >
                                    <span className="font-semibold text-gray-900">{s.ticker}</span>
                                    {s.name && s.name !== s.ticker && <span className="text-gray-500"> · {s.name}</span>}
                                 </button>
                              </li>
                           ))}
                        </ul>
                     )}
                     {stockError && <p className="text-sm text-red-600 mt-2">{stockError}</p>}
                  </div>

                  <div>
                     <span className="block text-sm font-medium text-gray-700 mb-2">Jenis chart</span>
                     <div className="grid grid-cols-2 gap-2">
                        {(
                           [
                              ['advanced', 'Lengkap', 'Candlestick + volume, 500px'],
                              ['mini', 'Ringkas', 'Grafik garis 12 bulan, 400px'],
                           ] as const
                        ).map(([value, label, hint]) => (
                           <button
                              key={value}
                              type="button"
                              onClick={() => setStockChartType(value)}
                              className={`text-left rounded-md border px-3 py-2 ${stockChartType === value ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
                           >
                              <span className="block text-sm font-medium text-gray-900">{label}</span>
                              <span className="block text-xs text-gray-500">{hint}</span>
                           </button>
                        ))}
                     </div>
                  </div>
               </div>
               <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setShowStockChartDialog(false)}>
                     Batal
                  </Button>
                  <Button type="button" onClick={insertStockChart} disabled={!stockQuery.trim()}>
                     Sisipkan
                  </Button>
               </DialogFooter>
            </DialogContent>
         </Dialog>
      </EditorContext.Provider>
   );
}
