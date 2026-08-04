-- Migration: Tabel emiten yang minimal
-- Semua metadata (nama, sektor, deskripsi) di-fetch otomatis dari Yahoo Finance
-- DB hanya untuk: kontrol tampil di listing + mapping ke tag artikel

CREATE TABLE IF NOT EXISTS emiten (
   id SERIAL PRIMARY KEY,
   ticker VARCHAR(10) NOT NULL UNIQUE,    -- e.g. 'BBCA' (tanpa .JK)
   tag_slug VARCHAR(255),                 -- link ke tag artikel, e.g. 'bbca' (opsional)
   is_active BOOLEAN DEFAULT true,        -- kontrol tampil di listing
   sort_order INTEGER DEFAULT 0,          -- urutan di halaman listing
   created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_emiten_ticker ON emiten(ticker);
CREATE INDEX IF NOT EXISTS idx_emiten_is_active ON emiten(is_active);
CREATE INDEX IF NOT EXISTS idx_emiten_sort_order ON emiten(sort_order);

-- Seed: daftar emiten populer yang ditampilkan di listing
-- tag_slug = lowercase ticker (sesuaikan jika slug tag berbeda)
-- Metadata (nama, sektor, dll) akan di-fetch otomatis dari Yahoo Finance
INSERT INTO emiten (ticker, tag_slug, sort_order) VALUES
   ('BBCA', 'bbca', 1),
   ('BBRI', 'bbri', 2),
   ('BMRI', 'bmri', 3),
   ('BBNI', 'bbni', 4),
   ('TLKM', 'tlkm', 5),
   ('ASII', 'asii', 6),
   ('GOTO', 'goto', 7),
   ('BYAN', 'byan', 8),
   ('ADRO', 'adro', 9),
   ('ANTM', 'antm', 10),
   ('AMMN', 'ammn', 11),
   ('CUAN', 'cuan', 12),
   ('PTBA', 'ptba', 13),
   ('UNVR', 'unvr', 14),
   ('INDF', 'indf', 15),
   ('ICBP', 'icbp', 16),
   ('KLBF', 'klbf', 17),
   ('SMGR', 'smgr', 18),
   ('PGAS', 'pgas', 19),
   ('MEDC', 'medc', 20),
   ('EXCL', 'excl', 21),
   ('ISAT', 'isat', 22),
   ('BSDE', 'bsde', 23),
   ('PWON', 'pwon', 24),
   ('MAPI', 'mapi', 25),
   ('AALI', 'aali', 26),
   ('SIDO', 'sido', 27),
   ('ACES', 'aces', 28),
   ('MNCN', 'mncn', 29),
   ('EMTK', 'emtk', 30)
ON CONFLICT (ticker) DO NOTHING;
