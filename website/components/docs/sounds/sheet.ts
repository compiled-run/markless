import type { PageSound } from './types.ts';

/** One take of a designed sound, with its recordings in `public/sounds/fx/`; a take that is a Button Sounds recording names that instead. */
export type SoundTake = { readonly take: string; readonly buttonSound?: string; readonly files: readonly string[] };

/** Everything one docs page can sound: its own entries, then the ones every page has, and the recordings they picked. The build writes one file per page. */
export type SoundSheet = {
	readonly entries: readonly PageSound[];
	readonly takes: Readonly<Record<string, readonly SoundTake[]>>;
};

/** A sheet asked for: `sheet` is there once `ready` settles, unless it `failed`. */
export type HeldSheet = { readonly ready: Promise<void>; sheet?: SoundSheet; failed?: true };
