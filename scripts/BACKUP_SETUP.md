# 🗄️ Auto Database Backup - Setup Guide

Backup otomatis PostgreSQL → Cloudflare R2 (GRATIS).

## ✅ Yang Sudah Ada

- ✅ Cloudflare R2 credentials sudah ada di `.env`
- ✅ Script backup: `scripts/auto-backup.mjs`
- ✅ AWS SDK sudah terinstall di dependencies

---

## 🚀 Setup (VPS/Server)

### 1. Install PostgreSQL client (jika belum ada)

```bash
# Ubuntu/Debian
sudo apt-get install postgresql-client -y

# Test
which pg_dump
```

### 2. Cek variabel .env di server

Pastikan file `.env` di VPS sudah ada:

```env
DATABASE_URL=postgresql://user:password@localhost:5432/dbname

# R2 credentials (wajib)
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BACKUP_BUCKET=emitenhub-media   # atau buat bucket baru "emitenhub-backups"

# Retensi (opsional, default 30 hari)
BACKUP_RETENTION_DAYS=30

# Notifikasi Telegram (opsional)
BACKUP_TELEGRAM_BOT_TOKEN=12345:ABC...
BACKUP_TELEGRAM_CHAT_ID=-100123456789
```

### 3. Test manual

```bash
cd /var/www/sansstocks
node scripts/auto-backup.mjs
```

Output yang diharapkan:

```
[2026-...] 🚀 Auto Backup Database - emitenhub
[2026-...] 📦 Membuat database dump...
[2026-...] ✅ Dump selesai: 15.23 MB
[2026-...] 🗜️  Mengkompress backup...
[2026-...] ✅ Kompresi selesai: 15.23 MB → 2.14 MB (hemat 85.9%)
[2026-...] ☁️  Mengupload ke R2: database-backups/emitenhub_backup_...
[2026-...] ✅ Upload sukses!
[2026-...] ✅ BACKUP BERHASIL!
```

### 4. Setup Cron Job (otomatis setiap hari)

```bash
crontab -e
```

Pilih salah satu jadwal:

```bash
# Setiap hari jam 2 pagi WIB (UTC+7 = 19:00 UTC)
0 19 * * * cd /var/www/sansstocks && node scripts/auto-backup.mjs >> /var/log/db-backup.log 2>&1

# Setiap Minggu jam 2 pagi WIB
0 19 * * 0 cd /var/www/sansstocks && node scripts/auto-backup.mjs >> /var/log/db-backup.log 2>&1
```

Cek log:

```bash
tail -f /var/log/db-backup.log
```

---

## 📱 Setup Notifikasi Telegram (Opsional)

Biar dapet notif tiap backup sukses/gagal:

1. **Buat bot**: Chat `@BotFather` → `/newbot` → ikuti instruksi → copy token
2. **Dapat Chat ID**: Chat `@userinfobot` → copy ID kamu
3. **Isi di `.env`**:
   ```env
   BACKUP_TELEGRAM_BOT_TOKEN=1234567890:ABCdefGHIjklMNOpqrsTUVwxyz
   BACKUP_TELEGRAM_CHAT_ID=123456789
   ```

Contoh notif yang diterima:

```
✅ Backup Sukses - emitenhub
📅 Waktu: 28/2/2026, 02.00.00 WIB
📁 File: emitenhub_backup_2026-02-28T19-00-00.sql.gz
💾 Ukuran: 2.14 MB
🗑️ Backup lama dihapus: 2
⏱️ Durasi: 12.3s
```

---

## ☁️ Cloudflare R2 - Bucket Backup Terpisah (Opsional)

Rekomendasi bikin bucket khusus backup agar lebih rapi:

1. Masuk [Cloudflare Dashboard](https://dash.cloudflare.com) → **R2**
2. Klik **Create bucket** → nama: `emitenhub-backups`
3. Update `.env`: `R2_BACKUP_BUCKET=emitenhub-backups`

**Lifecycle Rule** (auto hapus backup lama):

1. Di bucket → **Settings** → **Lifecycle Rules**
2. Add rule:
   - Prefix: `database-backups/`
   - Delete after: `90 days`

---

## 🔁 Restore Database

```bash
# 1. Download dari R2 (via Cloudflare dashboard atau rclone)
rclone copy r2:emitenhub-backups/database-backups/emitenhub_backup_DATE.sql.gz ./

# 2. Extract
gunzip emitenhub_backup_DATE.sql.gz

# 3. Restore
psql "$DATABASE_URL" < emitenhub_backup_DATE.sql
```

---

## 💰 Estimasi Biaya (Cloudflare R2 Free Tier)

| Item      | Limit Free    | Perkiraan Kita              |
| --------- | ------------- | --------------------------- |
| Storage   | 10 GB/bulan   | ~1-2 GB (30 backup × ~50MB) |
| Write ops | 1 juta/bulan  | ~30 (1 per hari)            |
| Read ops  | 10 juta/bulan | minimal                     |

**Total biaya: GRATIS ✅**

---

## 🛠️ Troubleshooting

| Error                            | Solusi                                                          |
| -------------------------------- | --------------------------------------------------------------- |
| `pg_dump: command not found`     | `sudo apt-get install postgresql-client`                        |
| `DATABASE_URL not found`         | Cek file `.env` ada dan isinya benar                            |
| `R2 credentials tidak ditemukan` | Cek `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` |
| Upload gagal                     | Cek bucket name di `R2_BACKUP_BUCKET` sudah benar               |
