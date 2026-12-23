# Integrasi draft EmitenHub

Worker mengirim artikel ke `POST /api/automation/articles`. Endpoint menghasilkan draft privat. Editor membuka draft dari dashboard EmitenHub dan menggunakan alur publikasi CMS.

## API key dari dashboard

1. Terapkan migrasi `002_automation_drafts.sql` dan `003_automation_api_key.sql` di database CMS. Atur `EMITENHUB_AUTOMATION_AUTHOR_ID` untuk menentukan penulis redaksi.
2. Masuk sebagai admin CMS dan buka **Integrasi Bot** dan pilih **Buat API key**. Salin key yang ditampilkan sekali. CMS menyimpan hash key.
3. Isi `EMITENHUB_API_TOKEN` dengan key baru dan `EMITENHUB_API_URL` dengan origin HTTPS CMS pada environment Automation. Restart dashboard dan worker Automation.
4. Uji pengiriman satu draf. Tombol **Ganti API key** mencabut akses key sebelumnya. Tombol **Nonaktifkan API key** mencabut akses integrasi sampai admin membuat key baru.

Key yang dibuat atau dinonaktifkan dari dashboard berlaku segera. Untuk instalasi yang memakai konfigurasi lama, CMS membaca `EMITENHUB_AUTOMATION_TOKEN_SHA256` sampai admin mengatur key di dashboard.

## Konfigurasi VPS melalui environment

1. Buat token acak 32 byte dalam format heksadesimal. Simpan nilai asli hanya di environment worker sebagai `EMITENHUB_API_TOKEN`. Di environment website, isi `EMITENHUB_AUTOMATION_TOKEN_SHA256` dengan SHA-256 heksadesimal dari string token tersebut. Set `EMITENHUB_AUTOMATION_AUTHOR_ID` ke ID penulis redaksi yang sudah ada.
2. Jika kategori dari AI bisa berbeda dari kategori CMS, set `EMITENHUB_AUTOMATION_CATEGORY_SLUG` ke slug kategori default. Tag dan ticker dicocokkan ke tag yang sudah ada. Tautan sumber utama masuk ke kolom sumber asli artikel.
3. Terapkan `src/db/migrations/002_automation_drafts.sql` melalui akun migrasi CMS. Uji di staging sebelum menerapkannya di VPS.
4. Set `EMITENHUB_API_URL` ke origin HTTPS website, misalnya `https://emitenhub.com`. Batasi jalur integrasi ke jaringan worker melalui reverse proxy bila tersedia. Pastikan origin website hanya dapat diakses lewat proxy tepercaya dan proxy menetapkan skema dari koneksi masuk. Simpan token di environment proses dan keluarkan header Authorization dari log.

Untuk membuat token dan digest secara lokal, jalankan perintah berikut. Isi kedua nilai langsung ke environment proses masing-masing.

```bash
node -e "const c=require('node:crypto');const t=c.randomBytes(32).toString('hex');console.log('EMITENHUB_API_TOKEN='+t);console.log('EMITENHUB_AUTOMATION_TOKEN_SHA256='+c.createHash('sha256').update(t).digest('hex'))"
```

## Kontrak

Body JSON memuat `articleId` (UUID automation), `title`, `slug`, `html`, `description`, `category`, `tags`, `tickers`, dan `references` (daftar objek berisi `title` dan `url`). Request memakai `Authorization: Bearer <token>` dan `Idempotency-Key: emitenhub:<articleId>:draft`.

Response menggunakan `201` untuk draft baru dan `200` dengan ID yang sama untuk pengiriman ulang. Respons memuat `externalId`, `status`, dan, jika origin situs tersedia, `editorUrl`. Pengiriman ulang mempertahankan perubahan yang sudah dibuat editor.
