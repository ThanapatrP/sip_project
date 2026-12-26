# CLAUDE.md

Guidance for Claude when working in this repo.

## What this is
SIP (Stylized Image Processing): a web app for stylized image effects — halftone, posterize, outline, dithering — chained into shareable presets (pass pipelines), with user-written GLSL passes. Portfolio/learning project first, product second.

**Read `context.md` first.** It holds the concept, assessment, roadmap, algorithms and open decisions. Don't duplicate it here.

## Current state
- Phases 1 and 2 are done, Phase 3 (built-in effects) is in progress; `tasks.md` has the exact state. Working now: open an image, pan and zoom, build a pipeline of blocks (add, remove, reorder, turn off, change settings), save and open it as a preset file, hold a button to see the original, and save the result as a PNG. Effects so far: Bayer dither and palette snap (colors from the image, or PICO-8), posterize, halftone, edge lines, chroma key, sticker outline, brightness, invert, and the size blocks Downscale, Upscale and Crop / extend. CPU steps exist only as a type; the engine can't run them yet.
- Images over 2048 px are scaled down for editing and saving. That is a decision, not a gap.
- To add an effect: one file in `src/effects/`, plus a line in `registry.ts`. The engine and UI need no changes.
- The full stack is decided in `context.md` → Tech stack. CodeMirror is chosen but not installed yet. Processing runs client-side.
- **Do not pick libraries outside that list on your own.** Open decisions are listed in `context.md` — ask before resolving any of them.
- When a decision is made, record it in `context.md` (tick the box + add a line to the Decision log).

## How to work with me (Gerr)
- Be direct and honest. Don't just agree. If an assumption is weak, push back; if I'm wrong, say so and explain why.
- Rate ideas out of 10 when I propose them.
- If unsure, say you're unsure. Don't guess — especially about browser API support, library capabilities or performance numbers. Verify or flag it.
- I learn by building: when implementing an algorithm (k-means, Bayer dithering, Sobel, etc.), explain the core idea briefly in comments or in chat; I want to understand it, not just get working code.
- Prefer clean, minimal UI.

## Engineering principles
- Raster output only — SVG/vector export is out of scope.
- Still-image pipeline first. GIF/video only after it's fast and stable.
- Effects are pure, composable blocks: a Frame (texture + size + metadata) goes in, a new Frame comes out, and every block can also read the original image (see `context.md` → Pipeline architecture). Presets are JSON in the app and in links; files export as JSONC and import as JSON or JSONC. The format, rules and the SIP shading language (GLSL + extras) are specified in `context.md` → Features. Follow that spec; ask before changing it.
- Keep a CPU reference implementation next to each GPU shader where practical, so results can be checked against each other.
- Don't hand-roll things a solid library already does well unless the goal is explicitly to learn it — ask.
- Watch performance and output size (texture sizes, per-frame costs) from the start.

## Commands
- Install: `npm install`
- Web dev server: `npm run dev` (http://localhost:5173, fixed port; must match `devUrl` in `src-tauri/tauri.conf.json`)
- Shader check page (dev only, not in builds): http://localhost:5173/?shader-check — type an effect (`void fragment()`, compiled with the shared header) or a full shader starting with `#version`, see compile/link errors
- Type-check + web build: `npm run build`
- Preview the web build: `npm run preview`
- Test: `npm test` (watch mode), `npm test -- --run` (once)
- Lint: `npm run lint`
- Desktop dev: `npm run tauri dev` (needs Rust)
- Desktop build: `npm run tauri build`
