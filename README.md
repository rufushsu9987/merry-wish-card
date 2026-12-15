# merry-wish-card

Merry Wish Card — make a Christmas card and send it as a link (Merry Shipmas).

The card is stored in the URL hash (`#c=`). Nothing is saved on a server, and there is no login.

## Run locally

```bash
npm ci
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173).

## Build

```bash
npm run build
```

Static files are written to `dist/`. Preview that build:

```bash
npm run preview
```

## Test

```bash
npx vitest run
```

`wrangler.jsonc` serves `dist/` as a static site with a single-page fallback. To try that locally after a build (this does not deploy):

```bash
npx wrangler dev
```
