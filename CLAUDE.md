# CLAUDE.md

Guidance for Claude when working in this repo.

## What this is
SIP (Stylized Image Processing): a web app for stylized image effects — halftone, posterize, outline, dithering — chained into shareable presets (pass pipelines), with user-written GLSL passes. Portfolio/learning project first, product second.

**Read `context.md` first.** It holds the concept, assessment, roadmap, algorithms and open decisions. Don't duplicate it here.

## Current state
- Idea stage. Repo is empty, nothing scaffolded.
- Stack: **Vite + React + TypeScript**. Processing runs client-side.
- **Do not pick libraries (WebGL helpers, encoding) or scaffold on your own.** Open decisions are listed in `context.md` — ask before resolving any of them.
- When a decision is made, record it in `context.md` (tick the box + add a line to the Decision log).

## How to work with me (Gerr)
- Be direct and honest. Don't just agree. If an assumption is weak, push back; if I'm wrong, say so and explain why.
- Rate ideas out of 10 when I propose them.
- If unsure, say you're unsure. Don't guess — especially about browser API support, library capabilities or performance numbers. Verify or flag it.
- I learn by building: when implementing an algorithm (k-means, Floyd–Steinberg, Sobel, etc.), explain the core idea briefly in comments or in chat; I want to understand it, not just get working code.
- Prefer clean, minimal UI.

## Engineering principles
- Raster output only — SVG/vector export is out of scope.
- Still-image pipeline first. GIF/video only after it's fast and stable.
- Effects are pure, composable passes: `(prev, original, params) -> image`. Presets are JSON in the app and in links; files export as JSONC and import as JSON or JSONC. The format, rules and the SIP shading language (GLSL + extras) are specified in `context.md` → Features. Follow that spec; ask before changing it.
- Keep a CPU reference implementation next to each GPU shader where practical, so results can be checked against each other.
- Don't hand-roll things a solid library already does well unless the goal is explicitly to learn it — ask.
- Watch performance and output size (texture sizes, per-frame costs) from the start.

## Commands
_(none yet — fill in once the project is scaffolded: install, dev, build, test, lint)_
