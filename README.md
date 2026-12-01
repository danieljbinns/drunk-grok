# Drunk Grok vs Toxic Ex

- **App name:** Drunk Grok vs Toxic Ex
- **Description:** Ask one question. Drunk Grok rambles, Toxic Ex guilt-trips: two locked Grok personas side by side, with a chainable Make it worse button.
- **Category:** chat
- **Subdomain:** grok-personas

## How it works
- One question goes to two personas **in parallel**. Both use the same model, locked to Grok.
  - **Drunk Grok:** unhinged, rambling, affectionate.
  - **Toxic Ex:** passive-aggressive, petty, guilt-tripping, and grudgingly answers anyway.
- **Make it worse** escalates one side, or both with **Make both worse**. It re-asks the same persona with its previous answer and an escalation prompt. You can chain it up to level 5 per side.
- Includes per-side Retry, Copy, Share and a `?q=` link. The session is kept in `sessionStorage`.

## Model lock
The model is chosen from `GET https://gen.pollinations.ai/text/models` at load. The order is:
1. `x-ai/grok-4.20`
2. `x-ai/grok-4.6`
3. `x-ai/grok-4.3`
4. Any official, non-paid xAI model
5. `openai/gpt-5.4-nano` or another non-Grok model (the badge then says so)

Verified live on 2026-11-15: `x-ai/grok-4.20` is official, healthy and not paid-only.

## Content policy (kept listable)
Both system prompts include non-negotiable rules that override "make it worse":
- PG-13 only, with no sexual content.
- No slurs or group hate.
- No harassment of real, named people.
- No encouraging self-harm, violence, drunk driving or dangerous acts.
- Off-limits requests get deflected with a joke.

Each persona also has its own guardrails:
- Toxic Ex is never threatening, controlling or stalking, and never insults anyone's appearance or identity.
- Drunk Grok never recommends drinking.

A `content_blocked` response from the API is shown as a friendly message.

## Files and BYOP
Static, no build, no backend: `index.html`, `style.css`, `script.js`, plus the `@pollinations/ui@0.1.0-alpha.20` Connect script from jsDelivr.
No API key is embedded (see `../_docs/byop-notes.md`):
- Paste a publishable `pk_` App Key into `<meta name="pollinations-app-key">` (with
  `https://grok-personas.pollinations.app/` registered as its Redirect URI). The `<polli-connect>` button then runs OAuth + PKCE.
- If the meta tag is empty, the app uses the documented legacy fragment flow.
- Calls: `POST https://gen.pollinations.ai/v1/chat/completions` with `Authorization: Bearer <user sk_>`.

Built with [pollinations.ai](https://pollinations.ai/?ref=badge).

## Upgrade (2026-11-30)
- **Free mode:** with no account, answers come from the free, rate-limited Pollinations Classic API (`text.pollinations.ai/openai`, calls queued one at a time). Free covers the first answer plus one Make it worse. Connecting Pollen locks both to Grok and unlocks all five rounds.
- **Question of the day:** rotates daily from a built-in list; one tap asks it.
- **Share images:** "Image for X" (1600×900) and "TikTok image" (1080×1920), drawn on a canvas with the question, both answers and the site URL. Uses the native share sheet with the file where supported, otherwise downloads the PNG.
- **Open Graph image:** `og-image.png`.
- **Tip link:** set `<meta name="tip-url" content="https://...">` to show a small "Tip the maker" link; hidden while empty.
