# 🚀 LCP Optimization untuk Mobile

## Masalah

LCP (Largest Contentful Paint) di mobile: **6,169ms** (target: < 2.5 detik)

## Optimasi yang Sudah Diterapkan

### 1. ✅ Image Size Optimization (Mobile-First)

-  **Preload size**: 400px untuk mobile (sebelumnya 800px)
-  **Default image**: 400px untuk mobile, 800px untuk desktop
-  **Srcset**: Responsive sizes untuk different breakpoints
-  **Quality**: 80% untuk LCP image (balance antara size dan quality)

### 2. ✅ Preload Strategy

-  Preload LCP image dengan `fetchpriority="high"`
-  Preload menggunakan size 400px (mobile-optimized)
-  Preconnect ke Supabase untuk faster DNS resolution

### 3. ✅ Image Loading Strategy

-  LCP image: `loading="eager"` + `decoding="sync"` + `fetchpriority="high"`
-  Non-LCP images: `loading="lazy"` + `decoding="async"`
-  Width/height attributes untuk prevent layout shift

### 4. ✅ Resource Prioritization

-  TradingViewWidget: `client:idle` (defer loading)
-  CategoryTabs: `client:load` (defer setelah LCP)
-  Non-critical CSS: Deferred loading

### 5. ✅ Network Optimization

-  Preconnect ke Supabase storage
-  DNS prefetch untuk external domains
-  Font preload dengan `font-display: optional`

## File yang Diperbaiki

1. `src/pages/index.astro`

   -  Preload size: 800px → 400px untuk mobile
   -  Quality: 75% → 80% untuk LCP

2. `src/components/FeaturedNews.astro`

   -  Preload size: 800px → 400px
   -  Quality: 75% → 80%

3. `src/components/ArticleCard.astro`

   -  Image sizes: Mobile-first (400px default)
   -  Srcset: Responsive untuk semua breakpoints
   -  Width/height attributes untuk CLS prevention

4. `src/layouts/Layout.astro`
   -  TradingViewWidget: `client:load` → `client:idle`

## Expected Results

### Before:

-  LCP: 6,169ms ❌
-  Image size: ~800px untuk mobile
-  No preload optimization

### After:

-  LCP: **Target < 2.5 detik** ✅
-  Image size: 400px untuk mobile (50% smaller)
-  Preload dengan size yang tepat
-  Faster image loading dengan preconnect

## Testing

1. **Test di PageSpeed Insights:**

   ```
   https://pagespeed.web.dev/
   ```

   -  Enter: `https://emitenhub.com`
   -  Run Mobile test
   -  Check LCP metric

2. **Check Network Tab:**

   -  Open DevTools → Network
   -  Filter: Images
   -  Check LCP image size (should be ~400px for mobile)
   -  Check if preload is working

3. **Verify Preload:**
   -  Check `<head>` section
   -  Look for: `<link rel="preload" as="image" href="..." fetchpriority="high">`
   -  Verify URL points to 400px image

## Additional Recommendations

### Jika LCP masih lambat:

1. **Reduce Image Quality lebih agresif:**

   ```javascript
   // Di getLCPPreloadUrl()
   params.set('q', '70'); // Turunkan dari 80 ke 70
   ```

2. **Use AVIF format (jika supported):**

   ```javascript
   params.set('f', 'avif'); // Lebih kecil dari WebP
   ```

3. **Inline critical CSS:**

   -  Pastikan critical CSS sudah inline
   -  Defer non-critical CSS

4. **Optimize server response time:**

   -  Check TTFB (Time to First Byte)
   -  Target: < 200ms

5. **Consider CDN:**
   -  Pastikan Cloudflare CDN aktif
   -  Check cache hit rate

## Monitoring

Setelah deploy, monitor:

-  LCP score di PageSpeed Insights
-  Real User Monitoring (RUM) data
-  Image load times di Network tab

---

**Last Updated:** 2025-01-13
**Target LCP:** < 2.5 seconds (mobile)
