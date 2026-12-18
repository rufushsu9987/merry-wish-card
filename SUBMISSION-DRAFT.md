# Submission Draft — Merry Shipmas

> Draft only — review and fill `<...>` placeholders before submitting.

- **Name:** Merry Wish Card
- **Tagline:** Make a Christmas card and send it as a link in 15 seconds.
- **Main Challenge:** Open build
- **Power-Ups:** none
- **Live URL:** https://merry-wish-card.rufushsu9987.workers.dev
- **Repo:** https://github.com/rufushsu9987/merry-wish-card
- **Starting point:** new this week; no prior code
- **Tools / AI:** Vite, React 19, TypeScript, Cloudflare Workers (static assets); Google Flow (theme frame artwork); Antigravity (`agy`) for all code; Codex code review
- **Versions:**
  - `v1` (2026-12-15): core share links (`#c=` URL-hash cards, live preview, zero backend)
  - `v2` (2026-12-16): 3 themes, client-side PNG download, OG/Twitter preview, error states, plus Flow 3:4 frame artwork
  - `v3` (2026-12-18): "Send one back" reply flow (`#reply=` prefill + history navigation) and P2 multi-line text fitting/column flow fix
- **What I learned:** Keeping arbitrary user input looking balanced inside fixed 3:4 illustrated frames turned out to be the trickiest part—especially matching on-screen DOM wrapping and Canvas PNG rendering when wishes have lots of explicit line breaks. Encoding the entire card state (and reply context) in URL hashes kept the architecture zero-backend and resilient across reloads and browser Back/Forward navigation, while still requiring careful validation and length limits.
- **Outside users:** <to be filled by Nicccle>
- **Peer feedback and the change it led to:** <pending>
- **License:** MIT
