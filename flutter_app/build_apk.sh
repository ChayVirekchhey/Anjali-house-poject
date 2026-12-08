#!/usr/bin/env bash
set -euo pipefail

# Build release APK for Anjali House SIMS Android app
# Usage:
#   GOOGLE_MAPS_API_KEY="your_android_maps_key" API_BASE_URL="https://your-server.org/api" ./build_apk.sh

API_BASE_URL="${API_BASE_URL:-http://10.0.2.2:3000/api}"
MAPS_KEY="${GOOGLE_MAPS_API_KEY:-}"

if ! command -v flutter >/dev/null 2>&1; then
  echo "Error: Flutter SDK is not installed in PATH. Install Flutter 3.22+ and Android SDK first."
  exit 1
fi

echo "Fetching Flutter packages..."
flutter pub get

echo "Running static analysis..."
flutter analyze

echo "Building Android release APK (--dart-define=API_BASE_URL=${API_BASE_URL})..."
flutter build apk --release \
  --dart-define="API_BASE_URL=${API_BASE_URL}" \
  --dart-define="GOOGLE_MAPS_API_KEY=${MAPS_KEY}"

echo "APK build complete: build/app/outputs/flutter-apk/app-release.apk"
