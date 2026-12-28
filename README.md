# SIP: Stylized Image Processing

A web app for stylized image effects such as halftone, posterize, outline and dithering, chained into shareable presets. You can also write your own effects in a GLSL-based shader language. Everything runs on your machine: no accounts, no uploads.

**Status:** early development. You can open an image, chain effects, save the chain as a preset file, and save the result as a PNG. Images larger than 2048 px are scaled down. Effects so far: Bayer dithering and palette snap (colors from the image, from another image, or PICO-8), posterize, halftone, edge lines, chroma key, sticker outline, brightness, invert, downscale, upscale and crop / extend.

## Stack

React, TypeScript, Vite, Tailwind CSS and raw WebGL2, with Tauri 2 for the desktop apps (Windows, then macOS) planned after the web version.

## Development

Requires Node.js. The desktop app also needs Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
npm install
npm run dev          # web app at http://localhost:5173
npm run tauri dev    # desktop app
```

| Command | What it does |
|---|---|
| `npm run build` | Type-check and build the web app |
| `npm run tauri build` | Build the desktop app |
| `npm test` | Run tests |
| `npm run lint` | Lint |

Design, architecture and roadmap are in [context.md](context.md).
