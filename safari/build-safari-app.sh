#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

SIGN_IDENTITY="${SIGN_IDENTITY:--}"
ARCH="$(uname -m)"
TARGET="${ARCH}-apple-macos13.0"
SDK_PATH="$(xcrun --show-sdk-path)"
MODULE_CACHE="/tmp/mydre-bastclip-swift-cache"
mkdir -p "$MODULE_CACHE"
export TMPDIR="/tmp"

echo "Building web extension assets (including Safari)..."
node build.mjs

APP_DIR="$ROOT_DIR/dist/safari-app/myDRE BastClip.app"
APPEX_DIR="$APP_DIR/Contents/PlugIns/myDRE BastClip Extension.appex"

rm -rf "$ROOT_DIR/dist/safari-app"
mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources"
mkdir -p "$APPEX_DIR/Contents/MacOS" "$APPEX_DIR/Contents/Resources"

# Generate AppIcon.icns from assets/icon128.png (pure PNG-based ICNS, no iconutil needed)
ICONSET_DIR="$ROOT_DIR/dist/safari-app/AppIcon.iconset"
mkdir -p "$ICONSET_DIR"
for sz in 16 32 64 128 256 512 1024; do
  sips -z "$sz" "$sz" "$ROOT_DIR/assets/icon128.png" --out "$ICONSET_DIR/icon_${sz}.png" >/dev/null
done
python3 - "$ICONSET_DIR" "$APP_DIR/Contents/Resources/AppIcon.icns" <<'PY'
import os, struct, sys
src_dir, dst_path = sys.argv[1], sys.argv[2]
entries = [
    (b'icp4', 'icon_16.png'),
    (b'icp5', 'icon_32.png'),
    (b'icp6', 'icon_64.png'),
    (b'ic07', 'icon_128.png'),
    (b'ic08', 'icon_256.png'),
    (b'ic09', 'icon_512.png'),
    (b'ic10', 'icon_1024.png'),
]
chunks = []
for tag, fname in entries:
    data = open(os.path.join(src_dir, fname), 'rb').read()
    chunks.append(tag + struct.pack('>I', len(data) + 8) + data)
body = b''.join(chunks)
with open(dst_path, 'wb') as f:
    f.write(b'icns' + struct.pack('>I', len(body) + 8) + body)
PY
rm -rf "$ICONSET_DIR"

# Copy plists and PkgInfo
cp "$ROOT_DIR/safari/App-Info.plist" "$APP_DIR/Contents/Info.plist"
cp "$ROOT_DIR/safari/Extension-Info.plist" "$APPEX_DIR/Contents/Info.plist"
printf 'APPL????' > "$APP_DIR/Contents/PkgInfo"

# Copy Safari Web Extension resources into the .appex bundle
cp -R "$ROOT_DIR/dist/safari/." "$APPEX_DIR/Contents/Resources/"

echo "Compiling Safari Web Extension binary ($TARGET)..."
swiftc \
  -O \
  -target "$TARGET" \
  -sdk "$SDK_PATH" \
  -module-cache-path "$MODULE_CACHE" \
  -parse-as-library \
  -application-extension \
  -module-name BastClipExtension \
  -framework Foundation \
  -framework AppKit \
  -framework SafariServices \
  -Xlinker -e -Xlinker _NSExtensionMain \
  "$ROOT_DIR/safari/SafariWebExtensionHandler.swift" \
  -o "$APPEX_DIR/Contents/MacOS/myDRE BastClip Extension"

echo "Compiling host macOS app ($TARGET)..."
swiftc \
  -O \
  -target "$TARGET" \
  -sdk "$SDK_PATH" \
  -module-cache-path "$MODULE_CACHE" \
  -module-name BastClipApp \
  -framework Cocoa \
  -framework SafariServices \
  "$ROOT_DIR/safari/main.swift" \
  -o "$APP_DIR/Contents/MacOS/myDRE BastClip"

echo "Signing bundles (identity: $SIGN_IDENTITY)..."
codesign --force --sign "$SIGN_IDENTITY" --entitlements "$ROOT_DIR/safari/Extension.entitlements" "$APPEX_DIR"
codesign --force --sign "$SIGN_IDENTITY" --entitlements "$ROOT_DIR/safari/App.entitlements" "$APP_DIR"

echo "Verifying signatures..."
codesign --verify --deep --strict --verbose=2 "$APP_DIR"

echo "Built Safari app bundle: $APP_DIR"
