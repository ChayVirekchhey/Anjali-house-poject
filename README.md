# Anjali House Student Information Management System (SIMS)

**Anjali House SIMS** is a bilingual (Khmer `km` / English `en`) web, Progressive Web App (PWA), and Flutter mobile platform built for **Anjali House NGO** in Siem Reap, Cambodia (*“អប់រំ ដើម្បីអនាគតកុមារ” — Education for Children's Future*).

## Live Architecture & Delivered Artifacts

1. **Authoritative Backend REST API & Database** (`/server.ts`, `/src/server/*`)
   - Node.js + Express REST API (`/api/*`) backed by normalized SQLite (`node:sqlite`, `data/anjali_sims.db`) with foreign keys, WAL mode, atomic transactions, audit logging, and a 60-second background event reminder dispatcher.
   - Scrypt password hashing, HMAC-SHA256 JWT authentication, role-based access control (`ADMIN`, `STAFF`, `STUDENT`), rate-limiting, path-confined uploads, and OpenAPI 3.0 documentation (`/api/docs` and `/api/openapi.json`).
   - Equivalent production T-SQL schema for SQL Server migration is provided in `/docs/sql_server_schema.sql`.
2. **Responsive Web Admin Dashboard & PWA** (`/src/*`, `/public/*`)
   - Complete 17+ module administrative portal + interactive **Mobile Companion Mode** inside the live app.
   - Offline service worker caching (`/public/sw.js`), Web App Manifest (`/public/manifest.webmanifest`), Light/Dark theme, Khmer/English switcher, and CSV report export.
   - Interactive Siem Reap campus & event location map via `@vis.gl/react-google-maps`.
3. **Flutter Mobile Application Source** (`/flutter_app/*`)
   - Complete Dart/Flutter source tree (`pubspec.yaml`, themes, Khmer/English localization, `google_maps_flutter`, `image_picker`, `build_apk.sh`) wired to the exact same `/api/*` endpoints.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### First-Run Administrator Claim
For security, no default administrator password is hardcoded in source code:
- **Option A (UI Setup):** Open the app in your browser and complete the **Initialize Administrator Account** screen on first launch (`admin@anjalihouse.org`).
- **Option B (Environment Variable):** Set `INITIAL_ADMIN_PASSWORD` in your environment before booting the server.

Seeded Staff & Student demo accounts can be created or updated from **Users & Permissions** once signed in as Administrator, or via public registration (which assigns the `STUDENT` role).

## Testing & Verification

```bash
npm test       # Runs unit & API integration tests (tsx --test src/**/*.test.ts)
npm run lint   # TypeScript typecheck (tsc --noEmit)
npm run build  # Production Vite bundle into dist/
npm start      # Runs production Node server on port 3000
```

## Documentation Index
- [System Architecture, ER Diagram, Flow & API Reference](./docs/ARCHITECTURE.md)
- [SQL Server (T-SQL) Production Migration DDL](./docs/sql_server_schema.sql)
- [User, Teacher, Admin, Flutter Build & Deployment Guide](./docs/USER_AND_ADMIN_GUIDE.md)
