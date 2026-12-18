# Ship Log — Merry Wish Card

All timestamps below are in **Taipei time (UTC+8)**.

## Milestones

- **2026-12-14 19:43 (UTC+8) — Kickoff:** Nicccle chose **Merry Wish Card** on the **Open build** track with a public repository and Cloudflare Workers free tier (`workers.dev`). Core concept: a no-login web app where you type a recipient and a Christmas wish to create a card with a share link, and the recipient can click to **send one back**.
- **2026-12-15 — M1 (v1):** Implemented the core composer form → live card preview → share link flow, with card data encoded directly in the URL hash (`#c=`) and no KV or backend database. PR #1 merged to `main` (`dc9c8d4`) on 2026-12-15. M1 deployed live at <https://merry-wish-card.rufushsu9987.workers.dev>.
- **2026-12-16 — M2 (v2):** Added 3 card themes (`classic`, `snow`, `gold`), client-side PNG download (Canvas API, zero new runtime dependencies), Open Graph / Twitter metadata with `og.png`, and explicit error states for malformed or oversized card links. PR #2 merged to `main` at 2026-12-16 10:40 (UTC+8).
- **2026-12-16 — Flow layout upgrade:** Added 3:4 Christmas frame artwork for all 3 themes in both the on-screen preview and PNG download. PR #3 opened on branch `agy/flow-layout-upgrade` (`60edeb3`). Deployed to the live Worker at 2026-12-16 15:06 (UTC+8) with Nicccle's approval.
- **2026-12-18 — PR #3 P2 fix:** Codex review on PR #3 identified one P2 issue: wishes with many explicit line breaks stretched the card beyond 3:4 and cropped the frame artwork. Fixed in commit `bf0f6aa` on the PR #3 branch by fitting text to the bounded inner area (auto-scale) and flowing extreme multi-line wishes into multiple columns both on screen and in PNG export. PR #3 is not merged yet.
- **2026-12-18 — M3 (v3):** Implemented the **"Send one back"** reply flow on branch `feat/m3-send-back-ship-log` (based on the PR #3 head):
  - Added a primary **Send one back** button on the shared card view (`#c=...`) alongside **Download PNG** and **Create your own**.
  - Added `#reply=<payload>` hash routing (`parseRouteHash`, `buildReplyHash`) and `deriveReplyPrefill` helpers with unit tests so back/forward navigation and page reloads preserve reply state while existing `#c=` links and invalid-payload error screens continue working unchanged.
  - Pre-filled the reply composer ("Send a wish back") with recipient `to` = original sender `f` (or empty with a placeholder when omitted), sender `from` = original recipient `t` (clamped safely to field limits), `theme` = received card's theme, empty `wish` auto-focused, a `"Replying to <sender>"` / `"Replying to this card"` context banner, and a **"Create your own"** button to return to a clean composer.
  - Generated reply share links use the exact same `#c=` encoding so every reply is a normal shareable card.

## Peer Review & Submission Status

- **Judging context:** 2/2/1 peer-review gate (give 2 reviews, receive 2 reviews, ship 1 feedback-driven change).
- **Peer feedback:** pending.
- **Submission deadline:** 2026-12-20 15:59 (UTC+8).

## Decisions

- **URL-hash state instead of a server or KV:** Storing the base64url JSON card payload in `#c=` (and reply prefill in `#reply=`) keeps cards self-contained in the link, avoids databases/KV, and works with browser history without sending card text to a server.
- **No login:** Anyone can open the app, write a wish, share a link, download a PNG, or send a card back immediately without creating an account.
- **Static hosting:** Deployed as static assets via Vite + Cloudflare Workers free tier (`wrangler.jsonc` single-page application fallback).
- **AI-assisted implementation:** All code written with Antigravity (`agy`), paired with Google Flow artwork for the 3:4 theme frames and Codex code review.
