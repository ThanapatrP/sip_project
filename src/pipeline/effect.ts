// What an effect is: its settings, an optional look at the whole image, and
// the steps that turn one frame into the next. Effects only describe work; the
// engine (tasks 2.3 to 2.7) runs it. That's why a new effect never needs an
// engine change.
//
// In the types below, S is the effect's param schema, P the param values that
// follow from it, and A whatever its analyze() returns.

import type { Size } from './frame'
import type { ParamSchema, ParamValues } from './params'

export interface Effect<S extends ParamSchema, A = undefined> {
  /** Stored in presets, so it can never change. */
  readonly id: string
  /** Shown in the block list. */
  readonly name: string
  /** Goes up when the effect's look changes, so old presets can keep the old look. */
  readonly version: number
  readonly params: S
  /**
   * Answers a question about the whole image before the steps run, e.g. "what
   * are its main colors?". A shader can't: it runs separately for every pixel.
   * Gets a small copy of the block's input, and the result is cached.
   */
  analyze?(input: ImageSample, params: ParamValues<S>): A | Promise<A>
  /** One or more, run in order. Each gets the previous one's output as PREV. */
  readonly steps: readonly Step<ParamValues<S>, A>[]
}

/** Any effect, for code that handles them all alike: the registry and the engine. */
export type AnyEffect = Effect<ParamSchema, unknown>

/** The CPU kind exists only as a type until an effect needs one (context.md → CPU steps). */
export type Step<P, A> =
  | { readonly kind: 'gpu'; readonly pass: ShaderPass<P, A> }
  | { readonly kind: 'cpu'; run(input: ImageData, ctx: StepContext<P, A>): Promise<ImageData> }

export interface StepContext<P, A> {
  readonly params: P
  /** What analyze() returned; undefined for effects without one. */
  readonly analysis: A
}

export interface ShaderPass<P, A> {
  /** The effect's GLSL: `void fragment()` and its own uniforms, no header (gl/glsl/header.ts). */
  readonly fragment: string
  /**
   * The output size, for steps that change it: whole pixels, at most 2048 on
   * the longest side. `width` and `height` are the input's here. Left out: the
   * output is as big as the input.
   */
  size?(ctx: PassContext<P, A>): Size
  /** The values for the uniforms declared in `fragment`. The header's built-ins are set by the engine. */
  uniforms(ctx: PassContext<P, A>): Uniforms
}

/** With the output size (in size(): the input size), for turning relative sizes into pixels. */
export interface PassContext<P, A> extends StepContext<P, A>, Size {}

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
