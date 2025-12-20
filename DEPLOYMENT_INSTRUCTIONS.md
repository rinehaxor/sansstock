# 🚀 Panduan Deployment Ulang VPS

## ⚠️ PENTING: Urutan yang Benar

Deployment harus dilakukan dengan urutan yang benar:

1. **Upload kode ke VPS** ← HARUS DILAKUKAN DULU
2. **Jalankan script deployment** ← BARU JALANKAN INI

## Persiapan

### 1. Upload Project ke VPS

Ada 2 cara untuk upload project:

#### **Cara 1: Menggunakan Git (RECOMMENDED)**

```bash
# SSH ke VPS
ssh user@your-vps-ip

# Buat direktori jika belum ada
sudo mkdir -p /var/www/sansstock
sudo chown -R $(whoami):$(whoami) /var/www/sansstock

# Clone atau pull project
cd /var/www/sansstock

# Jika belum pernah clone:
git clone https://github.com/rinehaxor/sansstock.git .

# Jika sudah pernah clone:
git pull origin main
```

#### **Cara 2: Menggunakan SCP**

```bash
# Dari komputer lokal (Windows PowerShell)
scp -r d:/ProjekGabut/sansstocks/sansstocks/* user@your-vps-ip:/var/www/sansstock/
```

### 2. Upload File .env

**SANGAT PENTING:** Jangan lupa upload file `.env`:

```bash
# Dari komputer lokal
scp d:/ProjekGabut/sansstocks/sansstocks/.env user@your-vps-ip:/var/www/sansstock/
```

Atau edit langsung di VPS:

```bash
# Di VPS
cd /var/www/sansstock
nano .env
# Paste isi .env Anda, lalu Ctrl+X, Y, Enter
```

### 3. Verifikasi File Sudah Terupload

```bash
# Di VPS, cek apakah file-file penting ada
cd /var/www/sansstock
ls -la

# Pastikan ada:
# - package.json
# - .env
# - src/
# - public/
# - astro.config.mjs
```

## Deployment

### 1. Jalankan Script Deployment

```bash
cd /var/www/sansstock
chmod +x redeploy-vps.sh
./redeploy-vps.sh
```

Script ini akan otomatis:

-  ✅ Menghentikan dan menghapus semua proses PM2
-  ✅ Menghentikan dan menonaktifkan semua service systemctl
-  ✅ Membersihkan file-file lama
-  ✅ Install dependencies (`npm install`)
-  ✅ Build aplikasi Astro (`npm run build`)
-  ✅ Setup PM2 dengan konfigurasi optimal
-  ✅ Konfigurasi Nginx dengan caching
-  ✅ Setup cache warmer otomatis

### 2. Jika Ada Error "package.json not found"

Berarti Anda belum upload kode. Kembali ke langkah **Persiapan** di atas.

## Setelah Deployment

### 1. Cek Status Aplikasi

```bash
# Cek PM2
pm2 status

# Cek logs PM2
pm2 logs emitenhub

# Cek Nginx
sudo systemctl status nginx
```

### 2. Test Website

```bash
# Test HTTP response
curl -I http://emitenhub.com

# Test cache status
curl -I http://emitenhub.com | grep X-Cache-Status
```

### 3. Setup SSL (Opsional tapi Direkomendasikan)

```bash
sudo certbot --nginx -d emitenhub.com -d www.emitenhub.com
```

## Troubleshooting

### Error: "package.json not found"

**Penyebab:** File project belum di-upload ke VPS.

**Solusi:**

```bash
# Di VPS
cd /var/www/sansstock
git pull origin main
# atau clone jika belum pernah
git clone https://github.com/rinehaxor/sansstock.git .
```

### Error: "npm error code ENOENT"

**Penyebab:** Sama seperti di atas, file tidak ada.

**Solusi:** Upload file dulu (lihat bagian Persiapan).

### Aplikasi Tidak Jalan

```bash
# Cek logs PM2
pm2 logs emitenhub --lines 100

# Restart aplikasi
pm2 restart emitenhub
```

### Nginx Error

```bash
# Cek logs Nginx
sudo tail -f /var/log/nginx/error.log

# Test konfigurasi
sudo nginx -t

# Restart Nginx
sudo systemctl restart nginx
```

### Error: "Connection refused" atau "502 Bad Gateway"

**Penyebab:** Aplikasi belum jalan atau crash.

**Solusi:**

```bash
# Cek status PM2
pm2 status

# Cek logs untuk error
pm2 logs emitenhub --lines 50

# Restart aplikasi
pm2 restart emitenhub
```

### Clear Cache

```bash
# Clear Nginx cache
sudo rm -rf /var/cache/nginx/emitenhub/*
sudo systemctl reload nginx
```

## Perintah Berguna

```bash
# View PM2 logs
pm2 logs emitenhub

# Restart aplikasi
pm2 restart emitenhub

# Stop aplikasi
pm2 stop emitenhub

# View Nginx error logs
sudo tail -f /var/log/nginx/error.log

# View Nginx access logs
sudo tail -f /var/log/nginx/access.log

# Clear cache
sudo rm -rf /var/cache/nginx/emitenhub/*

# Reload Nginx
sudo systemctl reload nginx

# Restart Nginx
sudo systemctl restart nginx
```

## Konfigurasi Cache

Script ini mengkonfigurasi caching sebagai berikut:

-  **Homepage**: 3 menit
-  **Artikel**: 30 menit
-  **Categories/Tags**: 5 menit
-  **Static assets** (CSS, JS, images): 1 tahun
-  **API routes**: Tidak di-cache
-  **Dashboard**: Tidak di-cache

Cache warmer akan berjalan otomatis setiap 5 menit untuk menjaga cache tetap fresh.

## Struktur Direktori

```
/var/www/emitenhub/
├── dist/              # Build output (dibuat saat npm run build)
├── node_modules/      # Dependencies (dibuat saat npm install)
├── logs/              # PM2 logs
├── src/               # Source code
├── public/            # Static files
├── .env               # Environment variables (HARUS DI-UPLOAD MANUAL)
├── package.json       # NPM dependencies
├── astro.config.mjs   # Astro configuration
└── ecosystem.config.cjs  # PM2 configuration (dibuat oleh script)
```

## Monitoring

### Cek Resource Usage

```bash
# CPU dan Memory
pm2 monit

# Disk usage
df -h

# Nginx cache size
du -sh /var/cache/nginx/emitenhub/
```

### Auto-restart

PM2 akan otomatis restart aplikasi jika:

-  Aplikasi crash
-  Memory usage > 500MB
-  Aplikasi tidak stabil (< 10 detik uptime)

## Update Aplikasi di Masa Depan

Untuk update aplikasi setelah ada perubahan kode:

```bash
cd /var/www/emitenhub

# Pull perubahan terbaru
git pull origin main

# Install dependencies baru (jika ada)
npm install

# Build ulang
npm run build

# Restart aplikasi
pm2 restart emitenhub

# Clear cache
sudo rm -rf /var/cache/nginx/emitenhub/*
sudo systemctl reload nginx
```

## Backup

Sebelum deployment, script otomatis membuat backup:

-  Nginx config: `/etc/nginx/sites-available/emitenhub.com.backup.TIMESTAMP`

Untuk restore backup Nginx:

```bash
sudo cp /etc/nginx/sites-available/emitenhub.com.backup.* /etc/nginx/sites-available/emitenhub.com
sudo nginx -t
sudo systemctl reload nginx
```

## Checklist Deployment

-  [ ] Upload kode ke VPS (via Git atau SCP)
-  [ ] Upload file `.env`
-  [ ] Verifikasi file `package.json` ada
-  [ ] Jalankan `./redeploy-vps.sh`
-  [ ] Cek `pm2 status` - aplikasi harus running
-  [ ] Test website dengan `curl -I http://emitenhub.com`
-  [ ] Setup SSL dengan certbot (opsional)
-  [ ] Monitor logs dengan `pm2 logs emitenhub`
