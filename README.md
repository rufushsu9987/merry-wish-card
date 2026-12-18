# Merry Wish Card

Make a Christmas card and send it as a link in 15 seconds — no login, no database, nothing stored on a server.

**Live URL:** <https://merry-wish-card.rufushsu9987.workers.dev>

## Features

- **Quick composer & live preview:** Fill in To, Wish, optional From, and pick a theme with real-time 3:4 card preview.
- **Self-contained share links (`#c=`):** Copy a link that holds the entire card in the URL fragment.
- **3 festive themes with 3:4 frame artwork:** `Classic`, `Snow`, and `Gold`, with automatic text fitting and multi-column wrapping for long or multi-line wishes.
- **Client-side PNG download:** Export a framed card image using the browser Canvas API (no external image-export dependencies).
- **Social link preview:** Open Graph and Twitter card metadata (`og.png`) for link previews.
- **Friendly error states:** Clear recovery messages for incomplete, corrupted, unsupported, or oversized card links.
- **Send one back:** Recipients opening a shared card can click **Send one back** to open a pre-filled reply composer and generate a standard `#c=` card link back.

## How Sharing & Reply Links Work

- **Card links (`#c=<base64url>`):** The card JSON (`v`, `t` recipient, `w` wish, optional `f` sender, optional `th` theme) is UTF-8 encoded as base64url inside the URL hash `#c=`.
- **Reply links (`#reply=<base64url>`):** Clicking **Send one back** on a received card navigates to `#reply=` with the same card payload so reload and browser Back/Forward navigation work cleanly. The reply composer swaps recipient and sender, keeps the received theme, focuses the wish box, and produces a regular `#c=` share link when copied.

## Local Development

```bash
npm ci
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

## Build & Preview

```bash
npm run build
```

Static files are written to `dist/`. Preview the production build locally:

```bash
npm run preview
```

`wrangler.jsonc` serves `dist/` as static assets on Cloudflare Workers with single-page application fallback. To test the Worker asset setup locally after building (does not deploy):

```bash
npx wrangler dev
```

## Test

```bash
npx vitest run
```

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite
- **Testing:** Vitest
- **Hosting:** Cloudflare Workers (static assets)

## Privacy

Nothing is stored on a server, and there is no login or tracking database. Card data lives solely in the URL hash (`#c=` / `#reply=`), which browsers do not send in HTTP requests to the server.

## Project Log & License

- See [SHIP-LOG.md](./SHIP-LOG.md) for the milestone history, decisions, and peer-review status.
- Licensed under the [MIT License](./LICENSE).
