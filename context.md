# Project Context: Stylized Image Processing (SIP)

> Source of truth for product direction, decisions and open questions.
> Update this file whenever a decision is made. `CLAUDE.md` holds working rules for Claude.

## Concept
A web app for **easy-to-use but stylized image processing**: halftone, posterization, outlining and similar effects. The goal is distinctive, artistic output with a simple UI, not a general-purpose photo editor.

## Status
Phases 1 and 2 done (see `tasks.md`): opens an image, runs it through a pipeline of blocks that can be edited and saved as a preset file, and saves a PNG. Phase 3 (the effects) is in progress. Target: portfolio/learning project. Platforms, in priority order: web (main), then Windows, then macOS. No accounts, free, all processing on the user's machine. Core: JSON presets of Effect blocks + a Custom shader block (GLSL-based).

## Tech stack *(decided 2026-12-24)*
One codebase: the web app is the main product. Desktop apps are wrappers around it and come later: Windows first, then macOS. No feature may depend on desktop.

| Layer | Choice | Notes |
|---|---|---|
| UI | React + TypeScript + Vite | |
| Styling | Tailwind CSS | |
| State | Zustand | Block list, params, UI state |
| Block reordering | dnd-kit | Sortable vertical list |
| Shader editor | CodeMirror 6 | GLSL highlighting; lighter than Monaco |
| GPU | **Raw WebGL2**, wrapped in our own small module | Not WebGPU yet: Safari needs macOS 26+, and Tauri on macOS uses the system WebKit |
| CPU-heavy work (k-means, analysis) | Web Worker | Keeps the UI responsive |
| Preset files | `jsonc-parser` | |
| Local storage | IndexedDB (web), files (desktop) | No accounts, no backend |
| Tests | Vitest | Transpiler, k-means, preset parsing |
| Desktop | **Tauri 2** | Small bundles; uses WKWebView (macOS) and WebView2 (Windows) |
| Web hosting | Vercel | Static files, no server |
| CI / builds | GitHub Actions + `tauri-action` | Builds `.dmg` and `.exe` |

**Platform layer rule:** everything platform-specific (open/save files, recent files, OS drag-and-drop) goes behind one `platform` module: web uses `<input type="file">` + downloads, desktop uses Tauri dialogs/fs. Nothing else in the app knows which platform it runs on.

**Two rendering engines:** the macOS app (and Safari users) run on WebKit; the Windows app (and Chrome/Edge users) run on Chromium. **For now, build and test on Chrome only**; Safari/WebKit gets one fixing pass before the macOS app (see `tasks.md` → Releases). To keep that pass small: use only core WebGL2, no optional extensions or Chrome-only browser APIs without a fallback, and keep GL code inside the GL module. If WebGL differences become a real problem, Electron (same Chromium everywhere, much larger app) is the fallback.

## Distribution *(decided 2026-12-24)*
- **Web:** static hosting, free.
- **macOS:** `.dmg`, **not notarized** (no $99/yr Apple Developer Program for now).
  - Must be at least **ad-hoc signed** (`signingIdentity: "-"` in Tauri config): Apple silicon Macs refuse to run completely unsigned code.
  - Users will see a "could not verify" / "damaged" warning on first open. Fix: System Settings → Privacy & Security → **Open Anyway**. Recent macOS no longer offers the right-click → Open shortcut. Power users: `xattr -dr com.apple.quarantine /Applications/SIP.app`.
- **Windows:** `.exe` (Tauri NSIS installer), **unsigned**.
  - SmartScreen shows "Windows protected your PC" → **More info → Run anyway**. Some antivirus tools may flag unsigned new apps; some workplaces block them.
  - Needs WebView2: built into Windows 11, usually present on Windows 10. The NSIS installer can bootstrap it if missing.
- **Mitigations:** GitHub Releases built by CI (public, reproducible), SHA-256 checksums for every file, and a README section with screenshots of the macOS/Windows "open anyway" steps.
- **Possible upgrades later:** Apple Developer Program ($99/yr) for notarization; Microsoft Store (free for individuals, Store signs MSIX packages); installable PWA.

## Honest assessment (from initial review)
- **As a product, as originally described: 5/10.** "Stylized filters, easy to use" has no differentiator. Photopea, Photoshop, Canva and many small single-purpose web tools already offer halftone, posterize and outline. Filters alone are easy to copy.
- **As a learning or portfolio project: 8/10.** Covers real CS topics (convolution, color quantization, sampling and dithering, GPU shaders, performance work) and produces a portfolio piece that looks good on screen.
- **Main open question:** *Who exactly is this for?* "People who want cool effects" is too vague. *(Resolved: portfolio/learning first.)*
- Market not researched yet. Check whether existing tools already do the chosen angle well before committing.

## Features

### 1. Presets: Effect block pipeline *(decided 2026-12-21, block model 2026-12-23)*
- A preset is an ordered list of **Effect blocks**. Each block takes the previous block's output as its input image and produces a new image for the next block, until the last block (a pipeline, not blended layers). See *Pipeline architecture* below.
- Block types:
  - **Built-in blocks** (`"type": "builtin"`): effects shipped with the app. Can run several steps (GPU passes, or CPU steps where a shader can't do the job) and an optional `analyze` step (e.g. *Palette snap* runs k-means on its input, then a snap shader).
  - **Custom shader block** (`"type": "custom"`): the user writes or imports a shader in the SIP shading language (see 3). One fragment pass.
- **Formats** *(decided 2026-12-21)*:
  - **In the app and in share links:** plain JSON (compact, `JSON.parse`/`JSON.stringify`).
  - **File export:** JSONC (`.sip.jsonc`). The app generates the comments from effect metadata (what each effect and param does, units, ranges), so exported files explain themselves.
  - **File import:** accepts JSON or JSONC (use `jsonc-parser`; don't strip comments with a regex, since GLSL `source` strings can contain `//`). Comments are thrown away on import.
  - Anything the user wants kept goes in the optional `name` / `note` fields (on the preset and on each block). These survive saving and show in the UI.
  - Pick one JSONC flavor: comments + trailing commas (VS Code style).
- Sharing: URL hash for small presets; a database is an option later.
- Example:
  ```json
  {
    "format": 1,
    "name": "Tinted halftone",
    "seed": 1234,
    "blocks": [
      { "type": "builtin", "effect": "posterize", "version": 1, "note": "few levels keep it graphic", "params": { "levels": 4 } },
      { "type": "custom", "name": "tint",
        "source": "shader_type sip_pass;\nuniform vec3 tint : color = vec3(1.0, 0.5, 0.2);\nvoid fragment() { COLOR = texture(PREV, UV) * vec4(tint, 1.0); }",
        "params": { "tint": [1.0, 0.5, 0.2] } },
      { "type": "builtin", "effect": "halftone", "version": 1, "params": { "cell": 0.01, "angle": 45 }, "enabled": true }
    ]
  }
  ```
- Rules:
  - **Named params only**, never positional.
  - **Sizes are relative** to the image (a fraction of the shorter side), so a preset looks the same at any resolution.
  - `format` versions the file. Each builtin has its own `version`, so improving an effect doesn't silently change old presets. Opening an older version converts its params to ones that give the same look.
  - Anything random uses the preset's `seed`, so results can be reproduced.
  - Every block can read both `PREV` (previous block's output) and `ORIGINAL` (source image, with the size blocks so far applied).
  - Optional `enabled` flag per block (default `true`).
  - Optional `name` / `note` on the preset and on each block.
  - Loading a preset that contains Custom shader blocks shows a warning before any custom code runs.
- Value: repeatable, shareable workflows. *Not* a network-effect moat for a small tool.

### 2. Video and GIF processing *(liked, 6/10: higher ceiling, much higher risk)*
- Few tools apply stylized effects to clips.
- Risks:
  - **Temporal flicker** (biggest problem): per-frame posterize, dither and edge detection make colors jump and outlines jitter. Needs stabilization, e.g. a palette locked across frames or blending with the previous frame.
  - **Performance:** 30 fps multi-step pipelines effectively require WebGL shaders.
  - **Encoding in the browser:** WebCodecs (support still varies) or ffmpeg.wasm (heavy, slow).
  - k-means posterization is expensive per frame.

### 3. Custom shaders: SIP shading language *(decided 2026-12-21: "level B")*
Used by the **Custom shader block**. GLSL ES 3.00 (WebGL2) plus Godot-style extras. **No custom parser**: the app does light text processing, then the browser's GLSL compiler validates the code.

```glsl
shader_type sip_pass;

uniform float amount : range(0.0, 0.1) = 0.02;
uniform vec3 tint : color = vec3(1.0, 0.5, 0.2);

void fragment() {
    vec4 c = texture(PREV, UV);
    COLOR = vec4(c.rgb * tint, c.a);
}
```

**Built-ins**
| Name | Type | Meaning |
|---|---|---|
| `PREV` | `sampler2D` | Output of the previous block (this block's input) |
| `ORIGINAL` | `sampler2D` | Source image without any color effects, but with the same crops and size changes as `PREV`, so the two always line up (see *Size blocks*) |
| `UV` | `vec2` | 0–1 texture coordinate; `(0,0)` = top-left, y grows downward |
| `COLOR` | `vec4` (out) | This block's output pixel |
| `TIME` | `float` | Seconds (GIF/video); `0.0` for still images |
| `RESOLUTION` | `vec2` | Output size in pixels |
| `PIXEL_SIZE` | `vec2` | `1.0 / RESOLUTION` |
| `MAX_PALETTE` | `#define` (32) | Fixed array size / loop limit for palettes |
| `PALETTE` | `vec3[MAX_PALETTE]` | Palette colors, sRGB 0–1 *(needs `uses palette;`)* |
| `PALETTE_OKLAB` | `vec3[MAX_PALETTE]` | Same colors in OKLab, for comparing *(needs `uses palette;`)* |
| `PALETTE_SIZE` | `int` | Number of valid entries; loop to `MAX_PALETTE` and `break` at this *(needs `uses palette;`)* |
| `srgb_to_linear(vec3)` | function | Undo the sRGB gamma curve |
| `srgb_to_oklab(vec3)` | function | sRGB → OKLab (same math as the app's JS version) |

**Directives**
- `uses palette;` → the engine supplies `PALETTE*` for this block: computed from the block's own input, or a locked palette from an earlier block (see *Metadata rules*). Without it, `PALETTE_SIZE` is 0. Explicit on purpose: detecting use from compiled uniforms would be hidden behavior.

**Naming rules for built-ins**
- App-provided data and constants: `UPPER_CASE` (like Godot). Users can't declare these names; the transpiler gives a clear error.
- Every built-in is a permanent promise: shared presets depend on it, so changing one must be versioned like a built-in effect.

**Uniform hints** (default value after `=`)
- `range(min, max[, step])` → slider (`float` or `int`)
- `color` → color picker (`vec3` / `vec4`)
- no hint → numeric/vector input; `bool` → checkbox

**Transpile steps**
1. Check for and strip `shader_type sip_pass;`; read and strip directives (`uses palette;`).
2. Parse `uniform` lines: collect name, type, hint and default to build the UI; strip the hints so the code is valid GLSL.
3. Prepend the header: `#version 300 es`, precision, built-in declarations.
4. Append `void main() { fragment(); }`.
5. Compile. A `#line 1` at the end of the header makes error line numbers match the user's code.

**Known limits**
- Error quality depends on the browser/GPU compiler.
- Unbounded loops can't be blocked, so they can hang the GPU. Mitigation: the shared-code warning plus WebGL context-loss recovery.
- Tied to WebGL2. Moving to WebGPU (WGSL) would need translation.
- One fragment pass per Custom shader block. No multi-pass custom shaders.
- Possible later: "level C", a real parser and type checker for better errors and loop limits.

## Pipeline architecture *(decided 2026-12-23)*

### Frames
Each block receives a **Frame** and returns a new Frame:
```ts
interface Frame {
  texture: WebGLTexture;   // pixels, stay on the GPU
  width: number;           // size can change between blocks (crop, pixelate, downscale)
  height: number;
  region: Region;          // which part of the opened image it shows, after crops and extends
  meta: { palette?: Palette /* and what the settings panel shows; later: histogram, average color, ... */ };
}

// S = the effect's param schema, P = the param values that follow from it, A = what analyze() returns
interface Effect<S, A = undefined> {
  id: string; name: string; version: number;
  params: S;                                           // drives the UI, defaults and types
  analyze?(input: ImageSample, params: ParamValues<S>, meta: FrameMeta): A | Promise<A>;  // optional whole-image step, cached
  analyzeParams?: (keyof S)[];                         // the params analyze() looks at; others don't start it again
  palette?(ctx: { params: ParamValues<S>; analysis: A }): PaletteUse;  // the palette it used, and whether to lock it
  upgrade?(params: object, version: number): object;   // params saved by an older version → the same look now
  steps: Step<ParamValues<S>, A>[];                    // one or more, run in order
}

type Step<P, A> =
  | { kind: "gpu"; pass: ShaderPass<P, A> }
  | { kind: "cpu"; run(input: CpuImage, ctx: { params: P; analysis: A; region: Region }): Promise<Uint8ClampedArray> };

interface ShaderPass<P, A> {
  fragment: string;                                    // GLSL, compiled with the shared header
  size?(ctx: { params: P; analysis: A; input: Size; blockInput: Size }): OutputSize;  // for steps that change the size; also run on ORIGINAL
  uniforms(ctx: { params: P; analysis: A; input: Size; blockInput: Size; width: number; height: number }): Uniforms;  // width/height: the output's
}

let frame = fromImage(original);
for (const block of blocks) frame = await block.run(frame);
draw(frame);                                           // only the last frame reaches the screen
```
- **Pixels and metadata travel separately.** Pixels are a GPU texture; `meta` is a CPU-side object. A shader can only output pixels, so anything about pixel content (palette, histogram) comes from an `analyze` step: render a small copy (at most 128 px), `readPixels` it, compute in JS. The copy picks single pixels at scrambled places instead of averaging, so it has only colors that are really in the image.
- **`analyze()` → steps:** the engine passes its result to every step of the block as `analysis`; a GPU step turns it into uniforms in `uniforms()`. Example: Palette snap's `analyze` returns the k-means colors, and its shader gets them as uniforms. `width` / `height` are there for values that depend on the image size, such as Bayer's cell size in pixels.
- **Frame → built-ins:** `texture` → `PREV`, `width/height` → `RESOLUTION`/`PIXEL_SIZE`, source image after the size blocks so far → `ORIGINAL`, palette → `PALETTE*`.
- **`INPUT`, for built-in effects with several steps:** `PREV` is the previous *step's* output, so after a blur the sharp picture would be gone. A step that declares `uniform sampler2D INPUT` gets the picture itself: what the block received or, after a step that changed the size, what that step made of it. `blockInput` is the size the block received. Not part of the SIP shading language, because custom shaders have one step.
- A Custom shader block is an Effect with one GPU step and no `analyze`.

### Size blocks *(decided 2026-12-25)*
Blocks that change the size of the picture, or which part of the source it shows. All other blocks keep the size they get.

| Block | Settings | Rules |
|---|---|---|
| Downscale | pixels on the shorter side; smooth (average) or sharp (pick one pixel) | never enlarges |
| Upscale | multiplier; "whole numbers only" (on by default, because other multipliers make uneven pixels) | always sharp; stops at 2048 px |
| Crop / extend | per side, or one value for all sides: negative crops, positive extends; in percent of the shorter side, or in pixels; new space is transparent or a color, and the color can also fill the parts that were already transparent | stops at 2048 px; with one value for all sides, they all stop together |

- **No frame is ever larger than 2048 px** on its longest side. A block that would go over it does as much as fits.
- **`ORIGINAL` goes through the same size blocks, but no other effects.** Shaders look positions up as a fraction of the size (`UV`), so after a crop the untouched source would no longer line up with the picture. After a downscale it would line up, but reading it at the small size would skip most of its pixels.
- **The saved PNG has the size the last block leaves.** The preview shows it as large as before the resize, with sharp pixels.
- Two exceptions to "sizes are relative": Downscale sets the pixel count itself, which is what makes a preset look alike on small and large images. Crop / extend can use pixels, for exact sizes such as a 2 px border around pixel art.
- **Sticker outline** (a border around the visible shape, for images with transparency) can add room for its border, which counts as an extend. The thickness is measured on the image before the room is added.

### Effect params *(decided 2026-12-25)*
Each param is described once, and its control, default value and TypeScript type all follow from that (`src/pipeline/params.ts`). Presets store only the values, by name.

| Type | Control | Value in presets |
|---|---|---|
| `float`, `int` | slider (`min`, `max`, optional `step`) | number |
| `bool` | checkbox | `true` / `false` |
| `color` | color picker | `[r, g, b]`, sRGB 0–1 |
| `select` | dropdown | one of its `options` (built-in effects only: `sip_pass` has no hint for it) |
| `palette` | swatches, and a place to drop an image to take the colors from | list of 1 to 32 colors, each `[r, g, b]`, sRGB 0–1 |
| `gradient` | a bar with a handle for each color (built-in effects only) | list of 2 to 8 stops `{ "at": 0–1, "color": [r, g, b] }`, sorted by `at`, sRGB 0–1. Two at the same place give a hard edge |
| `points` | a button to pick places by clicking on the preview (built-in effects only) | never saved: they belong to one image. In the app, `{ x, y }` as fractions of the opened image |

A number can have a unit (`%`, `px` or `°`), and any param can be hidden while it does nothing, depending on the values of other params (`showIf`: one value, or a list of them). Hidden values are still saved.

Plain vector inputs come with custom shaders (Phase 5).

### Pixel conventions *(decided 2026-12-24)*
- **Color: sRGB.** Frames hold sRGB-encoded values, the same values the image file stores. Textures use internal format `RGBA8`, **not** `SRGB8_ALPHA8`, which would convert to linear when sampled. Effects that need linear light or OKLab convert explicitly (`srgb_to_linear`, `srgb_to_oklab`). Accepted side effect: blurring and averaging in sRGB come out slightly darker than physically correct. That's fine for stylized output.
- **Y points down.** `UV` `(0,0)` is the top-left corner and `y = 1` is the bottom, the same as image files, `ImageData` and CSS. How:
  - Upload without `UNPACK_FLIP_Y_WEBGL`, so row 0 of every texture is the top row of the image.
  - When rendering into a frame texture, framebuffer row 0 is texture row 0, so `gl_FragCoord.y` also counts from the top inside the pipeline.
  - `readPixels` returns rows top-first, like `ImageData`, so readback, CPU steps and export need no flip.
  - Flip **once**, in the final draw to the canvas, because the canvas's row 0 is at the bottom.
- **Alpha: straight (not premultiplied).** Frames store the real color in `rgb` and coverage in `a`. For opaque images (most photos) this makes no difference; it only matters for transparent PNGs. How:
  - Upload with `UNPACK_PREMULTIPLY_ALPHA_WEBGL = false` (the WebGL default).
  - **Color effects** (posterize, palette snap, Bayer, anything that thresholds or compares colors) work directly on `rgb`, with no conversion.
  - **Effects that mix neighboring pixels** (blur, downscale, between-pixel sampling) must premultiply each sample before mixing, then divide by the mixed alpha afterwards (guarding `a = 0`). Otherwise the hidden color of transparent pixels bleeds in and makes dark fringes. Hardware `LINEAR` filtering mixes straight values before the shader sees them, so those effects sample with `texelFetch` / `NEAREST` and do the weighting themselves.
  - The canvas keeps the default `premultipliedAlpha: true`; the final display shader premultiplies (one line).
  - Readback is straight, like `ImageData` and PNG, so `analyze`, CPU steps and export need no conversion.
  - `PREV` and `ORIGINAL` in `sip_pass` return straight colors, and `COLOR` is straight.
  - Checked in Brave (Chromium) on 2026-12-25: a semi-transparent PNG that isn't shrunk reaches the GPU with its exact colors at every alpha level. Images over 2048 px are shrunk premultiplied and converted back (`sourceImage.ts`), so nearly transparent pixels lose some color precision there. Not checked in Safari or Firefox.

### CPU steps *(decided 2026-12-24)*
- For work where pixels depend on each other's results or on whole regions (e.g. pixel sorting, connected regions, low-poly triangulation). If a shader can do it, use a GPU step.
- **Built-in blocks only.** Custom blocks stay GLSL, so a shared preset can never run JavaScript.
- From outside, the block looks like any other: Frame in, Frame out. Inside, the engine does readback → `run` → upload.
- Cost: a readback and an upload each time (≈ 16 MB each way at 2048 × 2048), plus the CPU work. Heavy steps run in a Worker; if still too slow for live sliders, run on slider release.
- `block.run()` is async, so a newer edit can start while an older run is unfinished. Each run gets a number; results from outdated runs are discarded.
- The first one is *Replace colors* (2026-12-28), which runs in a Worker. While a slider is dragged, the Worker skips the fills in between and does only the newest.
- A step can be skipped when the settings don't need it (`isIdle`), and can list the params it `uses`, so that other sliders reuse its last result. *Gradient* does both.
- A block that would change nothing (`isIdle`, such as Replace colors without points) is skipped, so it costs no readback.

### Metadata rules
- **Default: compute on request.** A block that needs a palette (built-in Palette snap, or a Custom shader with `uses palette;`) gets one computed from **its own input**, cached per frame. Always accurate; costs one readback per block that needs it.
- **Lock (explicit):** a palette block can "lock palette", publishing its palette to `meta`; later blocks reuse it instead of recomputing (e.g. extract at block 2, reuse at the end). Palette snap and Bayer dither both have this option. A block that is set to a built-in or custom palette keeps that one. Never the default, because carried-forward metadata goes stale when blocks in between change the colors.

### Caching and performance
- Cache each block's output texture. When block N changes, re-run from N onward; blocks before it are reused.
- Memory: a 12 MP RGBA8 frame ≈ 48 MB, so 6 cached frames ≈ 290 MB. **The working resolution is capped at 2048 px (longest side)**: bigger images are scaled down when they are opened, and the saved PNG has the size the last block leaves, so the file is exactly what the editor shows. 2048 is the minimum `MAX_TEXTURE_SIZE` WebGL2 guarantees, so this works on every device. Sizes in presets stay relative, so a preset looks alike on images of different sizes.
- Ping-pong between two textures only works when sizes match. Use a small texture pool keyed by size.
- Readbacks for `analyze` happen only when something upstream changes.

### Block list UI
- Start with a **reorderable vertical list** (drag to reorder). A node graph (Blender-compositor style) is possible later; the `Effect` interface works for both.

## Core algorithms
- Color quantization: k-means, median cut
- Dithering: ordered (Bayer 2×2 / 4×4 / 8×8). No error diffusion (Floyd–Steinberg). Each dither cell gets one color, chosen from the average of its pixels, so blocks stay solid. The dither cell size is relative to the image (a fraction of the shorter side, rounded to whole pixels, minimum 1 px)
- Halftone: grid sampling, rotated screens, dot shapes
- Edge detection: Sobel, Canny (the *Edge lines* effect: lines along edges inside the picture)
- Distance to the nearest visible pixel (the *Sticker outline* effect: a border around the shape)
- Chroma key: distance in OKLab to the key color and its shades, which lie on a line through black (the *Chroma key* effect). It looks only at colors, so parts of the subject in the same color disappear too
- Flood fill: from a point, keep stepping to neighbors whose OKLab distance to the color at the point is small enough (the *Replace colors* effect). Pixels along the edge are unmixed: how far they lie on the line from the background color to the subject color is the share of the subject
- Gradient lookup: find the two colors on either side of a place from 0 to 1, and mix them in OKLab by how far it is between them. *Gradient map* uses a pixel's OKLab lightness as the place; *Gradient* uses where the pixel is, along an angle or from the middle
- GPU versions of the above as fragment shaders

## Roadmap
1. **Still-image pipeline on WebGL from day one**, effects chained as Effect blocks (Frame pipeline). A complete product on its own if time runs out.
2. **GIF support:** short, small, no audio. Safe place to solve flicker.
3. **Video support:** only once the pipeline is fast and stable.

## Open decisions
- [x] Target user: owner / portfolio first
- [x] Main angle: Effect block presets + Custom shader block; video/GIF later
- [x] Pipeline model: sequential blocks, presets stored as JSON
- [x] Custom shader language: GLSL + extras ("level B"), no custom parser
- [x] Tech stack: Vite + React + TypeScript
- [x] WebGL approach: raw WebGL2 in our own small module (not twgl, not three.js)
- [x] Processing runs client-side (WebGL2 + Workers)
- [x] Desktop: Tauri 2; macOS `.dmg` (ad-hoc signed, not notarized), Windows `.exe` (unsigned NSIS installer)
- [x] Block model: Built-in blocks + Custom shader block, each passing a Frame (image + size + metadata) to the next
- [x] Palette source: the block's own input by default; "lock palette" is an explicit option
- [x] Custom palette from a dropped image: the preset saves only the extracted colors, not the image
- [x] `shader_type` name: `sip_pass`
- [ ] Built-in function library: which helpers beyond `srgb_to_linear` / `srgb_to_oklab`, and naming (e.g. `sip_` prefix)
- [x] How a step receives the `analyze()` result: as `analysis`, next to `params` (see Pipeline architecture → Frames)
- [x] Working-resolution cap: 2048 px longest side, for editing and for the saved PNG
- [x] Changing the image size inside a pipeline: Downscale, Upscale and Crop / extend blocks (see *Size blocks*)
- [x] What `ORIGINAL` is after a size block: it goes through the same size blocks
- [ ] How presets are shared: URL hash vs database (note: presets with shader source can get too long for a URL)

## Decision log
_(add entries as `YYYY-MM-DD — decision — reason`)_
- 2026-12-21 — Target is portfolio/learning first — removes pressure to find a market niche before building.
- 2026-12-21 — Vite + React + TypeScript — processing is client-side, so no server framework is needed yet.
- 2026-12-21 — Presets are a JSON list of sequential passes (builtin + user) — simple, versionable, no parser needed.
- 2026-12-21 — Custom shaders use GLSL + Godot-style extras (level B) — small effort; a full parser can come later.
- 2026-12-21 — JSON inside the app and in links; JSONC with generated comments for file export; import accepts both; `note` fields instead of user comments — comments don't survive saving.
- 2026-12-21 — Dropped SVG / print-ready vector export — out of scope; output is raster only.
- 2026-12-23 — Effect block model: Built-in blocks + Custom shader block; each block passes a Frame (texture + size + meta) to the next — one interface for app effects and user shaders.
- 2026-12-23 — Metadata is computed from each block's own input by default; "lock palette" is explicit — carried-forward metadata goes stale.
- 2026-12-23 — Palette built-ins (`PALETTE`, `PALETTE_OKLAB`, `PALETTE_SIZE`, `MAX_PALETTE`) + `uses palette;` directive — palette extraction can't happen inside a fragment shader.
- 2026-12-23 — Keep `shader_type sip_pass;`.
- 2026-12-23 — Edit at max 2048 px longest side, export full size — 2048 is WebGL2's guaranteed minimum texture size; keeps cached frames ≈ 16 MB each.
- 2026-12-24 — Stack: React + TS + Vite, Tailwind, Zustand, dnd-kit, CodeMirror 6, raw WebGL2, Web Workers, Vitest — one codebase for web and desktop.
- 2026-12-24 — Desktop via Tauri 2 — much smaller than Electron; accept testing on WebKit (macOS) and Chromium (Windows).
- 2026-12-24 — Ship unsigned: `.dmg` (ad-hoc signed) and `.exe` — keep it free; users get one-time OS warnings, documented in the README.
- 2026-12-24 — Bayer for dithering; dropped Floyd–Steinberg — Bayer looks good and runs in one GPU pass; Floyd–Steinberg is sequential, so it would need a slow CPU step.
- 2026-12-24 — `Effect.passes` becomes `steps` (GPU or CPU), and `block.run()` is async — some effects can't be done in a shader; built-in blocks only.
- 2026-12-24 — Platform order: web (main), then Windows, then macOS — one version to finish and ship first.
- 2026-12-24 — Chrome only for now; Safari support postponed — less testing while building; WebGL2 is a shared standard, so fixes should be local.
- 2026-12-24 — Frames hold sRGB values in `RGBA8` textures — matches the source files; effects convert to linear/OKLab explicitly when they need it.
- 2026-12-24 — Y points down (`UV` `(0,0)` = top-left), with one flip at the final canvas draw — matches images, `ImageData` and CSS, so upload, readback and export need no flips.
- 2026-12-24 — Bayer dither cell size is relative to the image (min 1 px at preview size) — preview matches export and it follows the "sizes are relative" rule; cost: no true 1-pixel dithering in full-size exports.
- 2026-12-24 — Straight (non-premultiplied) alpha in frames — color effects, `ImageData`, PNG and CPU steps all use straight alpha; only effects that mix neighboring pixels premultiply internally, and the display shader premultiplies for the canvas.
- 2026-12-25 — Steps receive the `analyze()` result as `analysis`, next to `params`; a GPU step sets its uniforms with a `uniforms()` function — settled with the types (task 2.2) instead of in Phase 3, so adding an effect that analyzes its input doesn't change the engine.
- 2026-12-25 — Effect params: `float`, `int`, `bool`, `color` and `select`, described once per param — the control, default and TypeScript type come from one place, so they can't disagree.
- 2026-12-25 — Dither each cell's average color instead of every pixel's own — noise and fine detail broke the 2 × 2 px blocks up into single stray pixels; cost: some fine detail is lost.
- 2026-12-25 — Default dither cell is 1 px in the preview, was about 2 px — finest detail; bigger cells stay possible through the cell size setting.
- 2026-12-25 — Save the PNG at the editing size (max 2048 px), no full-size export; replaces the 2026-12-23 and 2026-12-24 entries about exporting at full size — the file is exactly what the editor shows, 1 px dither cells included, and there is no second render path; cost: no print-size output.
- 2026-12-25 — Size blocks: Downscale, Upscale and Crop / extend; the PNG has the size the last block leaves — makes real pixel art possible (downscale, dither, upscale).
- 2026-12-25 — Every frame is capped at 2048 px, also after Upscale and Extend — keeps the one size rule; cost: a photo that is already 2048 px can only be extended after a crop or downscale. How to tell the user is designed later.
- 2026-12-25 — `ORIGINAL` goes through the same size blocks as the picture, but no other effects — it always lines up and has the same size, so effects and custom shaders need no correction; cost: detail lost in a downscale is lost in `ORIGINAL` too.
- 2026-12-25 — Two outline effects: Sticker outline (a border around the shape) and Edge lines (Sobel, lines inside the picture) — they look completely different; "Outline" alone was ambiguous.
- 2026-12-25 — Steps of a built-in effect can read `INPUT`, the picture their block started with — Edge lines and Sticker outline draw on the picture after steps that replaced it.
- 2026-12-25 — k-means picks its starting colors with a fixed rule instead of randomly — the same image always gives the same palette, without using the preset's `seed`.
- 2026-12-25 — New effect: Chroma key — normal photos have no transparency, which Sticker outline needs. By default it removes the most common color along the image's border, so it works without picking a color.
- 2026-12-28 — A custom palette comes from an image the user drops on the block, and the preset saves only the extracted colors, not the image — presets stay small enough for a link, and the reference picture isn't shared; cost: changing the number of colors after reopening a preset means dropping the image again.
- 2026-12-28 — Presets will be backward compatible once development is done, which means every task in `tasks.md` is finished. Until then, also while the app is already online, changes may break saved presets: params and options can be renamed freely, with no conversion of old files — clear names matter more during development.
- 2026-12-28 — Palette setting: Image Extract, Built-in Palette or Custom Palette, each with its own setting below it (number of colors, palette name, list of colors). Presets store options by name, not by position — clearer in code, and reordering a dropdown can't change what a preset means.
- 2026-12-28 — Color control (brightness, contrast, hue and saturation in one block) will replace the Brightness effect — two blocks that both change brightness would be confusing.
- 2026-12-28 — Web hosting: Vercel, instead of Cloudflare Pages or GitHub Pages — it recognizes Vite by itself and gives every PR its own preview link. The app is only static files, so moving later is easy.
- 2026-12-28 — Phone layout (narrower than 768 px or lower than 480 px): the preview is the top half and nothing ever covers it; the blocks are the bottom half (left and right on a phone on its side), and tapping one opens its settings in a window that covers and dims only that half — every change stays visible while setting it.
- 2026-12-28 — The effect panel can be made bigger or smaller by dragging a handle, on phones (25–75% of the window) and desktop (20–60%); the sizes above are where it starts — long settings need more room than a short block list.
- 2026-12-28 — Undo and redo cover the pipeline (blocks, their settings, opening a preset), not the image, the zoom or the selection; 100 steps, gone after a reload. One slider drag, from press to release, is one step — undoing pixel by pixel would be useless.
- 2026-12-28 — New effect: Replace colors — Chroma key looks only at color, so it also eats greenish parts of the subject and is little use without a green screen. Replace colors changes only the area connected to points the user clicks, so nothing disappears by surprise. It fills with transparency or a color. Chroma key stays until both have been compared on real pictures.
- 2026-12-28 — Presets leave out the points of Replace colors but keep the block — points only fit the image they were picked on, and the block still shows where the step belongs. For the same reason, opening another image removes them.
- 2026-12-29 — New param type `gradient` (2 to 8 colors), shared by Gradient map and Gradient — two effects need it, so a real editor is worth it. Built-in effects only, like `select`.
- 2026-12-29 — Gradient map and Gradient are two separate effects — they share only the color lookup; angle, shape and where to apply it mean nothing for a gradient map.
- 2026-12-29 — Gradient can be limited to one color, to picked areas (the flood fill of Replace colors) or to transparent areas — matching by color alone also changes similar colors elsewhere, like Chroma key does. Overlay is the default blend, because normal hides the whole picture.
- 2026-12-29 — Sticker outline goes around everything that is at least 5% visible, not 50% — fainter rim pixels stayed see-through where the border didn't reach them. This means a soft shadow gets a solid backing too, like on a real sticker.
- 2026-12-29 — Error messages can be closed, and disappear at the next edit. Not the ones about a problem that is still there, like a missing WebGL2 — closing those would only hide why the preview doesn't work.
- 2026-12-29 — "Opening…" and "Saving…" appear only after 0.3 s — both usually take less (48 megapixels opened in 0.18 s on a Mac), and a message that flashes by is worse than none.
- 2026-12-29 — A preset file can be dropped on the window, like an image — it used to answer "Use a PNG", which is no help. It replaces the pipeline without asking, because undo brings it back.
