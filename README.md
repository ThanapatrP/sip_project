# SIP: Stylized Image Processing

A web app for stylized image effects such as halftone, posterize, outline and dithering, chained into shareable presets. You can also write your own effects in a GLSL-based shader language. Everything runs on your machine: no accounts, no uploads.

**Try it:** [sip-project-blush.vercel.app](https://sip-project-blush.vercel.app)

**Status:** early development. You can open an image, chain effects, save the chain as a preset file, and save the result as a PNG. Images larger than 2048 px are scaled down. Effects so far: Bayer dithering and palette snap (colors from the image, from another image, or a built-in palette), posterize, halftone, edge lines, gradient, gradient map, replace colors, chroma key, sticker outline, color control, invert, downscale, upscale and crop / extend.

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

## Credits

The built-in color palettes were made by others. Thank you!

| Palette | Colors | By |
|---|---|---|
| [PICO-8](https://lospec.com/palette-list/pico-8) | 16 | Lexaloffle Games, for the [PICO-8](https://www.lexaloffle.com/pico-8.php) fantasy console |
| [DawnBringer 32](https://lospec.com/palette-list/dawnbringer-32) | 32 | DawnBringer |
| [Nintendo Gameboy (BGB)](https://lospec.com/palette-list/nintendo-gameboy-bgb) | 4 | The default palette of the Game Boy emulator [BGB](https://bgb.bircd.org/); Lospec lists no author |
| [Borkfest](https://lospec.com/palette-list/borkfest) | 8 | clarigariccus |

Color values come from [Lospec](https://lospec.com/palette-list).

The placeholder image is "Le Superbe" (Kin-Yu, plate 3), engraved by François-Nicolas Martinet for [*Histoire naturelle des dorades de la Chine*](https://publicdomainreview.org/collection/chinese-fishes/) by Louis-Edme Billardon de Sauvigny (1780). Public domain.
