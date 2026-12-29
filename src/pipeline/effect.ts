// What an effect is: its settings, an optional look at the whole image, and
// the steps that turn one frame into the next. Effects only describe work; the
// engine (tasks 2.3 to 2.7) runs it. That's why a new effect never needs an
// engine change.
//
// In the types below, S is the effect's param schema, P the param values that
// follow from it, and A whatever its analyze() returns. NoInfer tells TypeScript
// not to guess S from that spot: shared functions such as findPalette() only
// know some of an effect's params.

import type { FrameMeta, PaletteUse, Region, Size } from './frame'
import type { ParamSchema, ParamValues } from './params'

export interface Effect<S extends ParamSchema, A = undefined> {
  /** Stored in presets, so it can never change. */
  readonly id: string
  /** Shown in the block list. */
  readonly name: string
  /** Goes up when the effect's look changes, so old presets can keep the old look. */
  readonly version: number
  /**
   * Turns the params an older version saved into ones that give the same look
   * now. Needed as soon as `version` is above 1. Params that `upgrade` leaves
   * out get their default, as always.
   */
  upgrade?(params: Readonly<Record<string, unknown>>, version: number): Record<string, unknown>
  readonly params: S
  /**
   * Answers a question about the whole image before the steps run, e.g. "what
   * are its main colors?". A shader can't: it runs separately for every pixel.
   * Gets a small copy of the block's input, and what earlier blocks published
   * about it. The result is cached.
   */
  analyze?(input: ImageSample, params: ParamValues<NoInfer<S>>, meta: FrameMeta): A | Promise<A>
  /**
   * The params that analyze() looks at. While these stay the same, dragging
   * another slider reuses the last result. Left out: all of them.
   */
  readonly analyzeParams?: readonly (keyof S & string)[]
  /**
   * For effects that use a palette, or find a color: which ones. Shown in the
   * settings, and passed on if they are locked. undefined: nothing to show.
   */
  palette?(ctx: StepContext<ParamValues<NoInfer<S>>, A>): PaletteUse | undefined
  /** Whether the block would change nothing with these params. It is then skipped, as if it were off. */
  isIdle?(params: ParamValues<NoInfer<S>>): boolean
  /**
   * One or more, run in order. Each gets the previous one's output as PREV.
   *
   * A step that also needs the picture itself declares `uniform sampler2D INPUT`:
   * what the block received or, after a step that changed the size, what that step
   * made of it. For example: blur, find the edges, then draw them on INPUT. It
   * isn't in the shared header, because custom shaders have only one step.
   */
  readonly steps: readonly Step<ParamValues<S>, A>[]
}

/** Any effect, for code that handles them all alike: the registry and the engine. */
export type AnyEffect = Effect<ParamSchema, unknown>

export type Step<P, A> =
  | { readonly kind: 'gpu'; readonly pass: ShaderPass<P, A> }
  | CpuStep<P, A>

/**
 * For work that a shader can't do (context.md → CPU steps). Gets all pixels, and
 * returns new ones for an image of the same size. The memory of `input.data` is
 * the step's own, so it can be handed over to a Worker.
 */
export interface CpuStep<P, A> {
  readonly kind: 'cpu'
  /** Whether the step isn't needed with these params. The next step then gets this one's input. Never for all steps of an effect. */
  isIdle?(params: P): boolean
  /**
   * For a block's first step: the params that run() looks at. While these and the
   * input stay the same, other changes reuse the last result. Left out: always runs.
   */
  readonly uses?: readonly (keyof P & string)[]
  run(input: CpuImage, ctx: CpuContext<P, A>): Promise<Uint8ClampedArray<ArrayBuffer>>
}

/** All pixels of a frame: sRGB, straight alpha, top row first. */
export interface CpuImage extends Size {
  readonly data: Uint8ClampedArray<ArrayBuffer>
}

export interface StepContext<P, A> {
  readonly params: P
  /** What analyze() returned; undefined for effects without one. */
  readonly analysis: A
}

export interface CpuContext<P, A> extends StepContext<P, A> {
  /** Which part of the opened image the input shows. */
  readonly region: Region
}

export interface ShaderPass<P, A> {
  /** The effect's GLSL: `void fragment()` and its own uniforms, no header (gl/glsl/header.ts). */
  readonly fragment: string
  /**
   * For steps that change the size. Left out: the output is as big as the input.
   *
   * The engine runs such a step on ORIGINAL too, so that it keeps lining up with
   * the picture (context.md → Size blocks). So a step should either change the
   * size or change the look, not both.
   */
  size?(ctx: SizeContext<P, A>): OutputSize
  /** The values for the uniforms declared in `fragment`. The header's built-ins are set by the engine. */
  uniforms(ctx: PassContext<P, A>): Uniforms
}

export interface SizeContext<P, A> extends StepContext<P, A> {
  /** The size of PREV. */
  readonly input: Size
  /**
   * The size of what the block received. Differs from `input` after the block's
   * own size step, and is the one to measure relative sizes on.
   */
  readonly blockInput: Size
}

/** `width` and `height` are the output's, for turning relative sizes into pixels. */
export interface PassContext<P, A> extends SizeContext<P, A>, Size {}

/** Whole pixels, at most 2048 on the longest side. */
export interface OutputSize extends Size {
  /**
   * For a crop or extend: where the output's top-left pixel lies on the input,
   * in input pixels. Pixels keep their size. Left out: the output shows
   * exactly what the input shows, at another size.
   */
  readonly start?: { readonly x: number; readonly y: number }
  /** Whether the 2048 px limit made it smaller than the settings ask for. The UI tells the user. */
  readonly isLimited?: boolean
}

/**
 * Uniform values by name. Vectors and arrays are flat lists of numbers: three
 * vec3 colors are 9 numbers. No GLSL types here, because the compiled program
 * can tell the engine whether a uniform is a float, an int or a vec3[]. An
 * image param would later add textures as one more kind of value.
 */
export type Uniforms = Readonly<Record<string, number | boolean | readonly number[] | Float32Array>>

/** A small RGBA copy of an image for analyze(): sRGB, straight alpha, top row first. ImageData fits this. */
export interface ImageSample {
  readonly width: number
  readonly height: number
  readonly data: Uint8ClampedArray
}

/**
 * Returns the effect unchanged. It exists for its types: inside the call,
 * TypeScript works out `params` from the schema and `analysis` from analyze(),
 * so a misspelled param name is a compile error.
 */
export function defineEffect<const S extends ParamSchema, A = undefined>(effect: Effect<S, A>): Effect<S, A> {
  return effect
}
