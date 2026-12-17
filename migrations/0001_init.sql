-- Tina's 衣橱 · 初始表结构

CREATE TABLE IF NOT EXISTS garments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  categories TEXT NOT NULL DEFAULT '[]',
  seasons TEXT NOT NULL DEFAULT '[]',
  size TEXT,
  price INTEGER,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'on_sale' CHECK (status IN ('on_sale', 'sold', 'shipped', 'returned')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  r2_key TEXT NOT NULL,
  thumb_key TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  byte_size INTEGER NOT NULL,
  shot_at TEXT,
  uploaded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS garment_images (
  garment_id INTEGER NOT NULL REFERENCES garments(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (garment_id, asset_id)
);

CREATE INDEX IF NOT EXISTS idx_garment_images_garment ON garment_images (garment_id, position);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);