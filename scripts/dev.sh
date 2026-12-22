#!/usr/bin/env bash
# Menjalankan backend FastAPI + frontend Vite sekaligus.
# Pemakaian: bash scripts/dev.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ -x "$HOME/.local/node/bin/node" ]; then
  export PATH="$HOME/.local/node/bin:$PATH"
fi

if [ ! -x backend/.venv/bin/uvicorn ]; then
  echo "Venv backend belum siap. Jalankan: bash scripts/setup.sh"
  exit 1
fi
if [ ! -f backend/.env ]; then
  echo "backend/.env belum ada. Jalankan: bash scripts/setup.sh"
  exit 1
fi

# Pastikan PostgreSQL lokal berjalan
bash scripts/pg.sh start >/dev/null

cleanup() {
  echo ""
  echo "Menghentikan server..."
  kill 0 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Backend  : http://127.0.0.1:8000  (Swagger: http://127.0.0.1:8000/docs)"
echo "Frontend : http://127.0.0.1:5173"
echo "Tekan Ctrl+C untuk menghentikan keduanya."
echo ""

(cd backend && exec .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload) &
(cd frontend && exec npm run dev) &

wait
