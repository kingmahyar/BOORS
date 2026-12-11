#!/bin/sh
cd "$(dirname "$0")"
if [ -x ./node/bin/node ]; then N=./node/bin/node; elif command -v node >/dev/null; then N=node; else echo "Node.js پیدا نشد. README را ببینید."; exit 1; fi
( sleep 2; (xdg-open http://127.0.0.1:8765 || open http://127.0.0.1:8765) >/dev/null 2>&1 ) &
exec "$N" server.js
