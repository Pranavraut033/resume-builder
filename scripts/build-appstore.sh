#!/bin/bash
# Builds the sandboxed Mac App Store app.
#   scripts/build-appstore.sh                 ad-hoc signed, for testing on this Mac
#   APP_CERT="Apple Distribution: …" INSTALLER_CERT="3rd Party Mac Developer Installer: …" \
#   PROFILE=path/to/Udaan.provisionprofile scripts/build-appstore.sh    uploadable .pkg
set -euo pipefail
cd "$(dirname "$0")/.."
APP_CERT="${APP_CERT:--}"
TEAM=ZHM3U97S4M
ID=com.pranavraut.udaan

# Stripped proc-macro libraries don't load on new macOS ("mis-aligned LINKEDIT").
export CARGO_PROFILE_RELEASE_STRIP=false CARGO_PROFILE_RELEASE_BUILD_OVERRIDE_STRIP=false

NEXT_PUBLIC_APPSTORE=1 npm run build
npm run prepare:tauri-server

# Every executable inside a sandboxed app needs its own sandbox entitlement.
find src-tauri/resources/next src-tauri/resources/cloudflared -type f -print0 | while IFS= read -r -d '' f; do
  case "$(file -b "$f")" in
    *Mach-O*executable*) codesign -f -s "$APP_CERT" --entitlements src-tauri/appstore-child.entitlements "$f" ;;
    *Mach-O*) codesign -f -s "$APP_CERT" "$f" ;;
  esac
done

npx tauri build --bundles app --features appstore --config src-tauri/appstore.conf.json
APP=src-tauri/target/release/bundle/macos/Udaan.app

ENT=$(mktemp)
cp src-tauri/appstore.entitlements "$ENT"
if [ "$APP_CERT" != "-" ]; then
  cp "${PROFILE:?set PROFILE to the Mac App Store provisioning profile}" "$APP/Contents/embedded.provisionprofile"
  /usr/libexec/PlistBuddy -c "Add :com.apple.application-identifier string $TEAM.$ID" \
    -c "Add :com.apple.developer.team-identifier string $TEAM" "$ENT"
fi
codesign -f -s "$APP_CERT" --entitlements "$ENT" "$APP"
codesign --verify --deep --strict "$APP"
echo "Built $APP"

if [ -n "${INSTALLER_CERT:-}" ]; then
  productbuild --component "$APP" /Applications --sign "$INSTALLER_CERT" src-tauri/target/release/bundle/Udaan.pkg
  echo "Built src-tauri/target/release/bundle/Udaan.pkg"
fi
