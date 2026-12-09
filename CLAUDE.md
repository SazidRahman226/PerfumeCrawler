# Perfume Finder

MERN app that searches every shop listed in `backend/links.md` for a perfume and shows price,
sizes and availability (or "Unavailable"). Features must stay the same unless asked otherwise.

## Layout

- `backend/` Node 22 + Express (ESM), Mongoose. Listens on `PORT` (default 7860, what Hugging Face expects).
  - `src/shops/` one adapter per storefront platform: `woocommerce.js`, `shopify.js`, `softs.js` (Softs.ai/Next.js). `index.js` auto-detects the platform and runs `searchShop`.
  - `src/lib/` `text.js` (query tokenising and match scoring), `http.js` (fetch with timeout), `cache.js` (Mongo TTL cache, in-memory fallback), `links.js` (parses `links.md`).
  - `links.md` the list of shops. Synced into the `shops` collection on startup; edit it and restart.
  - `test/` `node --test` suites; shop adapters are tested against fake local servers.
- `frontend/` React 18 + Vite, plain CSS (`src/styles.css`). API base comes from `VITE_API_URL`; empty means same-origin `/api`.
- `docker-compose.yml` local production-like stack: mongo, backend, frontend (nginx on :8080 proxying `/api`).
- Price tracking: `backend/src/tracker.js` re-checks products saved in the `tracked` collection (model in `models.js`) every `TRACK_INTERVAL_MIN` min with `searchShop(..., { fresh: true })`, finds the product by URL, and sends Telegram alerts (`lib/telegram.js`) on a drop. Drops are judged per size and only for sizes in stock (`findDrops`, tested in `test/tracker.test.js`). Routes: `/api/tracked`. Single-user, no auth; needs MongoDB. UI: `Tracked.jsx`, `TrackButton.jsx`, `tracking.jsx`.
- `docs/requirements.md` the original requirements.

## Commands

```bash
docker compose up --build                 # full stack at http://localhost:8080
cd backend && npm install && npm run dev  # API on :7860 (MONGODB_URI optional)
cd backend && npm test                    # unit + adapter tests
cd frontend && npm install && npm run dev # UI on :5173, proxies /api to :7860
cd frontend && npm run build              # production build
```

## Conventions and gotchas

- Normalized product shape returned by adapters: `name, url, image, available, price, regular_price, currency, stock_text, variants[], score`. Keep new adapters on this shape and add them to `ADAPTERS` and `detect()` in `backend/src/shops/index.js`.
- Matching is deliberately loose: filler words ("the", "de"...) are ignored and several search variants are tried (`searchVariants`). Change `text.js` carefully and update `test/text.test.js`.
- A product's availability with sizes is derived from its sizes (`finalizeVariants`).
- `searchShop` never throws; failures come back as `error` in the result. Results are cached ~5 min.
- Node's `fetch` ignores proxy env vars unless `NODE_USE_ENV_PROXY=1`. Some sandboxes block the shop domains, so live scraping may only work on a normal machine; rely on the fake-server tests there.
- Never commit `.env` files; use `.env.example`.

## Deployment targets (not live yet; test locally with Docker first)

- Frontend: Vercel (root dir `frontend/`, set `VITE_API_URL` to the backend URL).
- Backend: Hugging Face Docker Space (`backend/` Dockerfile, port 7860, runs as uid 1000; secrets `MONGODB_URI`, `CORS_ORIGIN`).
- Database: MongoDB Atlas.

## Git

- `main` is what Render's old Flask deploy tracked; new work happens on `development`. Don't push to `main` or open PRs unless asked.
