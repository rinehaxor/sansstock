# 🔧 Setup Sentry Error Monitoring

Sentry sudah diinstall dan dikonfigurasi untuk error monitoring. Ikuti langkah-langkah berikut untuk mengaktifkannya.

## 📋 Langkah Setup

### 1. Buat Akun Sentry (Gratis)

1. Kunjungi [https://sentry.io/signup/](https://sentry.io/signup/)
2. Buat akun baru (gratis)
3. Pilih platform: **Astro** atau **JavaScript**
4. Buat project baru

### 2. DSN Sudah Dikonfigurasi

DSN sudah dikonfigurasi di config files:

```
https://33b43453ab45ec0766d6fdb32aa690c3@o4510429387685888.ingest.us.sentry.io/4510429388996608
```

### 3. Tambahkan Auth Token (Opsional - untuk Source Maps)

Untuk upload source maps, generate auth token:

1. Buka Sentry Settings > Auth Tokens
2. Create New Token dengan scope: `project:releases`
3. Copy token yang dihasilkan

Tambahkan ke file `.env`:

```env
# Sentry Error Monitoring
SENTRY_DSN=https://33b43453ab45ec0766d6fdb32aa690c3@o4510429387685888.ingest.us.sentry.io/4510429388996608
PUBLIC_SENTRY_DSN=https://33b43453ab45ec0766d6fdb32aa690c3@o4510429387685888.ingest.us.sentry.io/4510429388996608
SENTRY_AUTH_TOKEN=your_auth_token_here
```

**Catatan:**

-  `SENTRY_DSN` - untuk server-side (API routes) - sudah hardcoded di config
-  `PUBLIC_SENTRY_DSN` - untuk client-side (browser) - sudah hardcoded di config
-  `SENTRY_AUTH_TOKEN` - untuk upload source maps (opsional)

### 4. Test Error Tracking

**Cara 1: Test Page (Recommended)**

1. Buka: `http://localhost:4321/test-sentry` (development) atau `/test-sentry` (production)
2. Klik tombol "Throw Test Error"
3. Cek Sentry dashboard: https://sentry.io/organizations/emitenhub/issues/
4. Error harus muncul dalam beberapa detik

**Cara 2: Manual Test**

1. Build & Deploy:
   ```bash
   npm run build
   ```
2. Trigger error di production
3. Error akan otomatis terkirim ke Sentry dashboard
4. Cek dashboard Sentry untuk melihat error

**⚠️ Catatan:** Hapus file `src/pages/test-sentry.astro` setelah testing selesai!

## ✅ Yang Sudah Dikonfigurasi

### Server-Side (API Routes)

-  ✅ Sentry integration di `astro.config.mjs`
-  ✅ Auto-capture errors di `error-handler.ts`
-  ✅ Error context & correlation ID
-  ✅ Filter development errors

### Client-Side (Browser)

-  ✅ Sentry config di `sentry.client.config.ts`
-  ✅ Auto-capture JavaScript errors
-  ✅ Session replay (10% sessions, 100% errors)
-  ✅ Performance monitoring

## 🎯 Fitur yang Aktif

### Paket Developer (Gratis):

-  ✅ 5.000 error per bulan
-  ✅ 5GB log
-  ✅ 5 juta span tracing
-  ✅ 50 sesi replay
-  ✅ Email notifications
-  ✅ Error grouping & deduplication
-  ✅ Stack traces
-  ✅ Source maps support

## 📊 Monitoring

Setelah setup, Anda bisa monitor:

-  **Errors** - Semua JavaScript & server errors
-  **Performance** - Slow API calls, page load times
-  **Sessions** - User sessions dengan errors
-  **Releases** - Track errors per deployment

## 🔍 Tips

1. **Source Maps** - Untuk stack traces yang lebih baik, enable source maps di production build
2. **Release Tracking** - Set release version untuk track errors per deployment
3. **Alerts** - Setup email/Slack alerts untuk critical errors
4. **Filtering** - Filter out noise (browser extensions, dll)

## 🚨 Troubleshooting

### Sentry tidak mengirim errors?

-  ✅ Pastikan `SENTRY_DSN` sudah di-set di `.env`
-  ✅ Pastikan `NODE_ENV=production` di production
-  ✅ Cek browser console untuk error Sentry initialization

### Terlalu banyak errors?

-  ✅ Adjust `tracesSampleRate` di config (default: 1.0 = 100%)
-  ✅ Filter errors dengan `ignoreErrors` di config
-  ✅ Setup error grouping di Sentry dashboard

## 📚 Dokumentasi

-  [Sentry Astro Integration](https://docs.sentry.io/platforms/javascript/guides/astro/)
-  [Sentry Free Tier](https://sentry.io/pricing/)
-  [Sentry Best Practices](https://docs.sentry.io/product/best-practices/)

---

**Status:** ✅ Sentry sudah dikonfigurasi, tinggal tambahkan DSN di `.env`!
