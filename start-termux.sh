#!/bin/sh
# اندروید (Termux): اجرا روی خود گوشی؛ فقط از خود گوشی قابل دسترسی است
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "ابتدا: pkg install nodejs"; exit 1; }
echo "در کروم باز کنید: http://localhost:8765  و گزینه «نصب برنامه» را بزنید"
exec node server.js
