# Tasks

Work plan for SIP. Design details live in `context.md`; this file only tracks what to build and in what order.

- One task should fit in one sitting and one commit. If it doesn't, split it.
- A phase is finished when everything under **Done when** is true, not when every box is ticked.
- Do tasks in the order listed. A task keeps its number when it moves, because code comments and commits refer to it.
- Tasks marked **(decide)** need an answer first. Record it in `context.md`.

## Phase 1: Basic UI

Just usable. One image, one hardcoded shader, no blocks yet.

**Done when:** I can open an image, see it with one effect applied, move one slider, and save a PNG.

- [x] 1.1 Remove the Vite template; add an empty layout: side panel + canvas area
- [x] 1.2 Open an image with a file picker and drag-and-drop
- [x] 1.3 GL module: create a WebGL2 context, compile and link a shader, show compile errors
- [x] 1.4 Draw a fullscreen triangle in one solid color
- [x] 1.5 **(decide)** Pixel conventions: sRGB, Y down, straight alpha (see `context.md` → Pixel conventions)
- [x] 1.6 Upload the image as a texture (max 2048 px on the longest side) and show it unchanged
- [x] 1.7 Apply the Bayer shader with a hardcoded palette
- [x] 1.8 One slider that updates a uniform and redraws
- [x] 1.9 Save the result as PNG
- [x] 1.10 Hold a button to see the original

Watch out: React StrictMode mounts components twice in dev, so GL setup needs a matching cleanup.

## Phase 2: Modular effects

The core of the app: a pipeline of blocks that can be changed while it runs.

**Done when:** I can add, remove, reorder, turn off and adjust blocks, the image updates correctly each time, and a new effect can be added without touching the engine.

### Engine
- [x] 2.1 Shared shader header with the built-in names (`PREV`, `ORIGINAL`, `UV`, `COLOR`, `TIME`, `RESOLUTION`, `PIXEL_SIZE`), `MAX_PALETTE` and the color helpers
- [x] 2.2 Types: `Frame`, `Effect`, `Step`, `ShaderPass`, `ParamSchema`. Steps receive the `analyze()` result as `analysis` (see `context.md` → Frames)
- [x] 2.3 Render into a texture through a framebuffer, then draw that texture to the screen
- [x] 2.8 Effect registry with two tiny test effects (invert, brightness), plus the current Bayer dither with its hardcoded palette, so the app keeps a real effect until 3.8. Test every registered effect: unique id, and each `select` default is one of its options
- [x] 2.4 Run a list of blocks in order with async `run()`; discard results from outdated runs
- [x] 2.5 Support several GPU steps inside one block
- [x] 2.6 Texture pool keyed by size
- [x] 2.7 Cache each block's output; re-run only from the changed block onward

### Block list
- [x] 2.9 Zustand store for the block list and params
- [x] 2.10 Show the list; add and remove blocks
- [x] 2.11 Turn a block on and off
- [x] 2.12 Generate a block's controls from its `ParamSchema`
- [x] 2.13 Drag to reorder with dnd-kit

### Presets
- [x] 2.14 Convert the pipeline to preset JSON and back, with tests
- [x] 2.15 Save and open a preset file; show a clear error if it is invalid
- [x] 2.16 **(decide)** Export size: the editing size, max 2048 px. Larger images are scaled down, and the PNG is exactly what the editor shows (works since 1.9)

Not in this phase: CPU steps. Only the type exists until an effect needs one.

## Phase 3: Built-in effects

Written in plain GLSL with the shared header from 2.1. No custom shader block yet.

**Done when:** every effect below works alone and combined with the others, and the saved PNG looks the same as the preview.

For each effect: write the shader, define its params, add a CPU reference with a test where practical, and check it in Chrome.

Each chunk is one PR.

### A. Size blocks
First, so every later effect is tested with changing sizes. Rules in `context.md` → Size blocks.

- [x] 3.11 Let a step choose its output size, and make the preview follow it; Downscale
- [x] 3.12 Upscale
- [x] 3.13 Crop / extend. The picture should not jump around in the preview while cropping
- [x] 3.16 Crop / extend in percent or pixels, and the same on all sides; filling transparent parts with the color; typing exact values
- [x] 3.14 `ORIGINAL` goes through the same size blocks as the picture

### B. Simple effects
One GPU step each, no engine changes.

- [x] 3.1 Posterize
- [x] 3.2 Halftone (rotated grid, dot shapes)
- [x] 3.20 Color control: brightness, contrast, hue and saturation in one block. Replaces the Brightness effect

### C. Outlines
Several steps each. Needs A: Sticker outline makes room like Extend does, and Edge lines can read `ORIGINAL`.

- [x] 3.3 Edge lines (Sobel), from the previous result or from `ORIGINAL`
- [x] 3.4 Smoother edge lines: blur, then Sobel, then threshold (first real multi-step block)
- [x] 3.15 Sticker outline: a border around the visible shape, with a "Make room" option
- [x] 3.18 Sticker outline: sharpness, from smooth sides to hard pixels

### D. Colors from the image
3.5 comes first, the rest builds on it.

- [x] 3.6 **(decide)** How a step receives the result of `analyze()`: as `analysis`, next to `params` (decided early, for 2.2)
- [x] 3.5 `analyze()`: small readback plus k-means, with tests
- [x] 3.7 Palette snap
- [x] 3.8 Bayer dither using the extracted palette (2×2, 4×4, 8×8), with the cell size relative to the image
- [x] 3.9 Lock palette: later blocks reuse an earlier palette
- [x] 3.17 Chroma key: make one color transparent, found along the image's border or chosen (own PR)
- [x] 3.19 Custom palette: drop an image on the block to use its main colors; the preset saves only the colors (own PR)

## Phase 4: UI polish

**Done when:** someone who has never seen the app can load an image and get a result they like without help.

- [ ] 4.1 Visual pass: spacing, type, colors, icons
- [ ] 4.2 Starter preset picker with thumbnails
- [x] 4.3 Zoom and pan the canvas
- [ ] 4.4 Undo and redo
- [ ] 4.5 Empty, loading and error states
- [ ] 4.6 Recover when the GPU context is lost
- [ ] 4.7 Keyboard use and focus states
- [x] 4.8 Small window sizes: on phones, the preview on top and the blocks below (left and right on its side), with a block's settings in a window over the blocks' half
- [ ] 4.10 Design the message for a size setting that is limited by the 2048 px cap (now a red line under the settings)
- [ ] 4.11 Crop by dragging the edges on the picture
- [x] 4.12 Pinch to zoom on touch screens
- [x] 4.13 Drag a handle to make the effect panel bigger or smaller
- [ ] 4.9 Watch one person use it without helping; fix the biggest problem

## Phase 5: `sip_pass` and the custom shader block

**Done when:** I can write a `sip_pass` shader in the app, get controls from its uniforms, see errors on the right line, and save it in a preset.

- [ ] 5.1 Transpiler: `shader_type`, header, `main()`, correct error line numbers, with tests
- [ ] 5.2 Parse uniforms, hints and defaults into a `ParamSchema`, with tests
- [ ] 5.3 `uses palette;` directive
- [ ] 5.4 Clear errors for reserved names, unknown hints and unsupported types
- [ ] 5.5 Custom shader block running in the pipeline
- [ ] 5.6 CodeMirror editor with GLSL highlighting; recompile shortly after typing stops
- [ ] 5.7 On a compile error, keep showing the last working result
- [ ] 5.8 Save custom blocks in presets
- [ ] 5.9 Warn before running custom code from an opened preset
- [ ] 5.10 **(decide)** Which helper functions to include, and how to name them
- [ ] 5.11 Two or three example shaders

## Releases

Web is the main platform. Desktop starts only once the web version is online and stable.

- [x] R1 Web: deploy to a static host (after phase 3, then on every release): https://sip-project-blush.vercel.app
- [ ] R2 Windows: `.exe` built by CI, tested on a real Windows machine
- [ ] R3 Safari: test every effect, open, save and export; fix what breaks (needed before macOS, which uses the same engine)
- [ ] R4 macOS: ad-hoc signed `.dmg` built by CI

## Not scheduled yet

- Image param: an effect setting where you pick an image, such as a paper texture, a custom halftone dot or a reference image for the palette (3.19 saves only its colors; keeping the image too would be an extra option). Start with images shipped with the app and saved in presets by name; the user's own images come after that. **(decide)** how presets store those: embedded, they make a preset file large and too big for a link
- Background fill: like a bucket tool, but it fills with transparency. Unlike Chroma key, it removes only pixels connected to where the fill starts, so a white shirt can survive on a white wall. Its own block, because it needs a CPU step (flood fill)
  - Part 1: build the CPU path, and fill from the image's border. No clicking, so it also works in shared presets. Soft edges as in Chroma key, only along the filled area. Measure the speed at 2048 px
  - Part 2: also fill from points clicked on the preview, for enclosed gaps such as between an arm and the body. Needs a pick mode, because dragging pans. **(decide)** a new `points` param type in the preset format, stored relative to the opened image; points rarely fit another image
- Pixel sorting: in every row or column, sort the stretches of pixels whose brightness lies within a chosen range, which gives glitchy streaks. Settings: direction, range, what to sort by (brightness, hue or saturation), reverse. Needs a CPU step, like Background fill; whichever comes first builds the CPU path
- Starter presets: make 3 to 5 that show the effects off. The starter preset picker (4.2) needs them
- Share links (URL hash or database, still open)
- JSONC preset export with generated comments
- GIF, then video
