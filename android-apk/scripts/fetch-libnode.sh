#!/bin/sh
# libnode.so (Node.js 18 برای اندروید، پروژه nodejs-mobile) و سرفایل‌های آن را از بسته npm می‌گیرد.
# فقط یک بار لازم است. نیازمند: node و npm و اینترنت. حجم دانلود حدود ۱۰۰ مگابایت.
set -e
cd "$(dirname "$0")/.."
DEST=app/libnode
if [ -f "$DEST/bin/arm64-v8a/libnode.so" ] && [ -d "$DEST/include/node" ]; then echo "libnode از قبل هست."; exit 0; fi
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
( cd "$T" && npm pack nodejs-mobile-react-native@18.20.4 >/dev/null 2>&1 && tar xzf nodejs-mobile-react-native-18.20.4.tgz \
    package/android/libnode/bin/arm64-v8a package/android/libnode/bin/armeabi-v7a package/android/libnode/include )
rm -rf "$DEST"; mkdir -p "$DEST"
cp -r "$T/package/android/libnode/bin" "$DEST/bin"
cp -r "$T/package/android/libnode/include" "$DEST/include"
ls -la "$DEST"/bin/*/libnode.so
