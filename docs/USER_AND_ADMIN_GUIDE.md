# Anjali House SIMS — User, Admin, Flutter & Deployment Guide

## 1. Environment Variables (`.env`)
| Variable | Purpose | Required |
|---|---|---|
| `PORT` | HTTP server port (defaults to `3000`) | Optional |
| `JWT_SECRET` | Secret key used to sign JWT auth tokens | Recommended in production |
| `INITIAL_ADMIN_PASSWORD` | Pre-seeds `admin@anjalihouse.org` on cold start | Optional (or claim via UI) |
| `VITE_GOOGLE_MAPS_API_KEY` | Browser Google Maps JavaScript API key | Optional (fallback card shown if unset) |

## 2. Role Capabilities
- **Admin (`ADMIN`)**: Full access to Dashboard KPIs, Student CRUD & Approvals, Class Transfers, Attendance, Grades, Teachers, Classes, Calendar/Events, News, Gallery uploads, Q&A replies, Contact inbox, User management, Audit Logs, Reports + CSV export, and Organization Settings.
- **Staff (`STAFF`)**: Academic operations (Students, Approvals, Attendance, Grades, Classes, Transfers, Calendar/Events, News, Gallery, Q&A replies, Reports). Cannot manage users or system settings.
- **Student / Parent (`STUDENT`)**: View own student records, attendance, grades, public News, Calendar/Events + Reminders, Gallery, Campus Location map, submit Q&A and Contact inquiries.

## 3. Flutter Mobile App Build Guide (`/flutter_app`)
The Flutter source tree connects to the exact same backend server (`API_BASE_URL`).

### Android APK Build (Local Machine with Flutter SDK 3.22+ & Android SDK)
```bash
cd flutter_app
chmod +x build_apk.sh
GOOGLE_MAPS_API_KEY="YOUR_ANDROID_MAPS_KEY" \
API_BASE_URL="https://your-anjali-server.org/api" \
./build_apk.sh
```
Output APK: `flutter_app/build/app/outputs/flutter-apk/app-release.apk`

### iOS Setup
1. Open `flutter_app/ios/Runner.xcworkspace` in Xcode.
2. Add `GMSApiKey` in `Info.plist` for Google Maps SDK (`AppDelegate.swift` reads it cleanly at launch and registers the attribution ID).
3. Build with `flutter build ios --dart-define=API_BASE_URL=https://your-anjali-server.org/api`.

## 4. Database Backup & Restore
SQLite stores all data in `data/anjali_sims.db`.
- **Backup**: Copy `data/anjali_sims.db` (alongside `-wal` / `-shm` if running, or stop the server briefly before copying).
- **Restore**: Replace `data/anjali_sims.db` and restart `npm start`.
