#!/usr/bin/env bash
# Setup sekali jalan untuk lingkungan pengembangan NikeStock AI (macOS/Linux).
# - Membuat venv Python & install dependensi backend
# - Install dependensi frontend
# - Menyiapkan .env backend
# - Menjalankan PostgreSQL lokal (pgserver) dan inisialisasi database + seed demo
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# Node.js: gunakan yang ada di PATH, atau instalasi lokal ~/.local/node
if ! command -v node >/dev/null 2>&1; then
  if [ -x "$HOME/.local/node/bin/node" ]; then
    export PATH="$HOME/.local/node/bin:$PATH"
  else
    echo "Node.js tidak ditemukan. Pasang Node.js LTS terlebih dahulu (mis. dari nodejs.org)."
    exit 1
  fi
fi
echo "Node $(node -v) · npm $(npm -v)"

echo "[1/5] Menyiapkan virtualenv Python backend..."
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -q --upgrade pip
backend/.venv/bin/pip install -q -r backend/requirements-dev.txt

echo "[2/5] Menginstal dependensi frontend..."
(cd frontend && npm install --no-audit --no-fund)

echo "[3/5] Menyiapkan backend/.env..."
if [ ! -f backend/.env ]; then
  PGDATA="${NIKESTOCK_PGDATA:-$HOME/.local/share/nikestock-pgdata}"
  SECRET="$(python3 -c 'import secrets; print(secrets.token_hex(24))')"
  cat > backend/.env <<ENV
DATABASE_URL=postgresql+psycopg2://postgres@/nikestock_ai?host=$PGDATA
JWT_SECRET=$SECRET
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=480
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
ML_ARTIFACT_DIR=app/ml/artifacts
SEED_DEMO_DATA=true
ENV
  echo "backend/.env dibuat."
else
  echo "backend/.env sudah ada, dilewati."
fi

echo "[4/5] Menjalankan PostgreSQL lokal & inisialisasi database..."
bash scripts/pg.sh start
(cd backend && .venv/bin/python scripts/init_db.py --reset)

echo "[5/5] Selesai!"
cat <<'INFO'

Langkah berikutnya:
  bash scripts/dev.sh          # menjalankan backend (127.0.0.1:8000) + frontend (127.0.0.1:5173)
  Buka http://127.0.0.1:5173

Akun demo:
  Admin   : admin@nikestock.id / Admin123!
  Manager : manager@nikestock.id / Manager123!

Setelah login sebagai Admin, buka menu "Prediksi AI" lalu klik "Latih Model" dan "Jalankan Prediksi".
INFO
