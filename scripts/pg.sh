#!/usr/bin/env bash
# Menjalankan / memeriksa PostgreSQL lokal (pgserver) untuk NikeStock AI.
# Pemakaian: scripts/pg.sh [start|status]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PY="$ROOT/backend/.venv/bin/python"
PGDATA="${NIKESTOCK_PGDATA:-$HOME/.local/share/nikestock-pgdata}"
CMD="${1:-start}"

if [ ! -x "$PY" ]; then
  echo "Venv backend belum ada. Jalankan dulu: bash scripts/setup.sh"
  exit 1
fi

case "$CMD" in
  start|status)
    mkdir -p "$(dirname "$PGDATA")"
    "$PY" - "$PGDATA" "$CMD" <<'EOF'
import sys
import pgserver

pgdata, cmd = sys.argv[1], sys.argv[2]
srv = pgserver.get_server(pgdata, cleanup_mode=None)
uri = srv.get_uri()
print(("PostgreSQL berjalan: " if cmd == "start" else "PostgreSQL aktif: ") + uri)
EOF
    ;;
  *)
    echo "Pemakaian: $0 [start|status]"
    exit 1
    ;;
esac
