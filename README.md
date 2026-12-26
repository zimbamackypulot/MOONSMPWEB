# Moon SMP — DIMS Portal

Svelte 5 + Vite + Tailwind. `npm run dev` runs everything locally (file storage in `data/`, realtime over SSE).

## Deploy on Vercel with Firebase (recommended — no server key needed)
1. Firebase console → Build → **Authentication** → Get started → Sign-in method → enable **Email/Password**.
2. Build → **Firestore Database** (create if missing) → **Rules** → paste `firestore.rules` → Publish.
3. Project settings → General → Your apps → **Web** (</>) → register app → copy the config values.
4. Vercel → Settings → Environment Variables: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` (see `.env.example`). Redeploy.
5. Register `luckyboyph18@gmail.com` on the site → Admin. Firestore snapshots give true realtime.
Without the `VITE_FIREBASE_*` variables the app uses the Node backend below.

## Deploy on Vercel with the Node backend (Upstash Redis / Firestore Admin key)
1. Import this repo in Vercel (framework preset: Vite).
2. Database — pick one:
   - **Firebase (Firestore):** Firebase console → Project settings → Service accounts → *Generate new private key*. Paste the whole JSON (any layout) into a Vercel env var `FIREBASE_SERVICE_ACCOUNT`. Enable Firestore (production mode; the server uses the Admin SDK, so rules can stay locked).
   - **Upstash Redis:** Storage tab → add Upstash Redis (injects `KV_REST_API_URL` / `KV_REST_API_TOKEN`).
   Firebase is used whenever `FIREBASE_SERVICE_ACCOUNT` is set.
3. Settings → Environment Variables → `ADMIN_EMAIL` = the email that should become Admin (that email gets Admin when it registers; without it, the first person to register becomes Admin).
4. Redeploy, then register that email.

Realtime on Vercel uses 2.5 s polling every 4 s (serverless can't keep connections open). Backend code is shared: `server/core.ts`.
