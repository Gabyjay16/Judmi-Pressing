# Judmi Pressing

Judmi Pressing is a React/Vite operations dashboard for customer records, laundry sessions, and garment photos.

## Cloudflare Pages

The production Pages project is `judmi-pressing`, connected to this repository's `main` branch. Pages builds with `npm run build` and publishes `dist/`. The Pages Functions API stores app state in the D1 database `judmi-pressing-db` and photos in the R2 bucket `judmi-pressing-photos`.

The production environment must have `APP_PASSWORD` configured as a Cloudflare **secret** (at least 16 characters). Do not commit this value or place it in a Vite-prefixed variable. The API rejects customer-data requests without a valid signed session. The optional AI analysis endpoint also needs `GEMINI_API_KEY` as a Cloudflare secret; without it, the app continues to provide its local ledger calculations.

The D1 schema is in `migrations/0001_create_app_state.sql`. The Pages bindings and migration directory are documented in `wrangler.toml`.

## Local development

Install dependencies with `npm ci`. Run the existing local Express setup with `npm run dev`, check TypeScript with `npm run lint`, run tests with `node --import tsx --test src/utils/*.test.ts`, and build production assets with `npm run build`.
