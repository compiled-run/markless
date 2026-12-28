import type { SoundName } from 'button-sounds';

/** When a moment sounds. With no `when`, a moment sounds on the press of `control`. */
export type Trigger =
	| { readonly press: true }
	| { readonly release: true }
	/** An attribute of `control` changing value while it matches; with `every`, any write of it; with `replaced`, only when it already had a value, so a first write is not a change. `class` and `style` are attributes too. With `owed`, a change the browser kept silent because the reader had not pressed anything yet sounds on their first press, when that press lands on `control` and it still matches. */
	| { readonly attribute: string; readonly every?: true; readonly replaced?: true; readonly owed?: true }
	/** An element matching `control` put in; with `settle`, once its own animations finish. */
	| { readonly appears: true; readonly settle?: true }
	| { readonly leaves: true }
	/** The element's text changing; with `every`, any write of it, even the same text again. */
	| { readonly text: true; readonly every?: true }
	/** A script animating `control` with `element.animate()`; with `duration`, only an animation that long in ms. */
	| { readonly animate: true; readonly duration?: number }
	/** A CSS animation by one of these names starting, iterating or ending on `control`; a restart counts again. With `loop`, the sound runs while one of them is running. */
	| { readonly animation: readonly string[]; readonly at?: 'start' | 'iteration' | 'end' }
	/** A mouse or pen entering `control`, once until it leaves, or keyboard focus landing on it visibly; never touch, never before the reader's first gesture on the page, and at most one hover sound per 120 ms across the page. */
	| { readonly hover: true }
	/** A press, by pointer or by Enter or Space, on an element matching this selector in the same example; it sounds on each element there matching `control`, so touching a control brings back what it plays. */
	| { readonly touch: string };

/** How the press-sounds box makes a moment happen and how many sounds it then expects; an entry without one is skipped there with a warning. */
export type Check = {
	/** Clicks the first visible match, in the result frame once one shows. */
	readonly press?: string;
	/** Focuses `on` and presses these keys in turn. */
	readonly keys?: { readonly on: string; readonly press: readonly string[] };
	/** A driver written in the box, by name, for a moment no plain press brings about. */
	readonly driver?: string;
	/** Sounds expected from one check; 1 when absent, 0 for a moment the check must not set off, `'beats'` for one per beat `control`'s animation ran, at least one. */
	readonly occurrences?: number | 'beats';
};

type Shared = {
	readonly control: string;
	/** Keys (`KeyboardEvent.key` or `.code`) that count as pressing `control` while focus is in its example, besides Enter and Space on the control itself. */
	readonly keys?: readonly string[];
	/** For a slider (`input[type="range"]`): sounds on every step its value takes, by pointer or key, instead of on the press. */
	readonly steps?: true;
	readonly check?: Check;
};

/** Something that looks like a button or control, pressed: one of Josh Comeau's Button Sounds. */
export type UiSound = Shared & {
	readonly ui: SoundName;
	/** A trim on the recording's level, 1 as the library plays it. */
	readonly volume?: number;
	/** Plays instead while the control is already on, so turning it off sounds different. */
	readonly undo?: { readonly when: string; readonly sound: SoundName };
	/** An element that takes typing: any character typed while focus is inside it plays `ui` too. */
	readonly typed?: string;
};

/** A designed sound from `soundboard/fx-takes.json`. Without `take` it is silent on docs pages and plays only where `?fx=event:take` forces a take, as the sound rounds do. */
export type MomentSound = Shared & {
	readonly fx: string;
	/** The owner's chosen take, or several whose variations play as one pool. */
	readonly take?: string | readonly string[];
	/** `after` delays the sound that many ms; `afterReduced` replaces it for readers who asked for reduced motion. */
	readonly when?: Trigger & { readonly after?: number; readonly afterReduced?: number };
	/** Only sounds when the element's text holds this. */
	readonly textMatches?: string;
	/** Only sounds when the element's text, trimmed, is exactly this. */
	readonly textIs?: string;
	/** Only sounds, and a loop only keeps going, while an element matching this is in the same example. */
	readonly while?: string;
	/** Never sounds, and a loop stops, while an element matching this is in the same example, as a loading screen over a walker. */
	readonly unless?: string;
	/** Picks the variation from text on screen: the first `map` key the text of the nearest `selector` holds names a variation, counted from 1. */
	readonly variationFrom?: { readonly selector: string; readonly map: Readonly<Record<string, number>> };
	/** Silent for readers who asked for reduced motion, for a sound that only accompanies movement. */
	readonly motionOnly?: true;
	/** Loops while `control` matches; stops when it stops matching or leaves, on mute and when the page hides. Loop entries of one `fx` on one element are one loop: an attribute change from one's `control` to another's keeps it playing and moves it to the other's `volume`. */
	readonly loop?: true;
	/** For a loop: stops `ms` after its last trigger, fading over `fade` ms (`fadeOut` when absent), so it sounds while the reader works the example and then rests; unmuting does not start it again. */
	readonly hold?: { readonly ms: number; readonly fade?: number };
	/** How long a loop fades out when it stops, in ms; 30 when absent. Every loop fades in over 150 ms. */
	readonly fadeOut?: number;
	/** For a loop: an element in the same example whose value, or number in its text, is where in the file the loop starts, in seconds, wrapping round the file. */
	readonly startAt?: string;
	/** For a press: jumps this event's running loop in the same example forward by `by` seconds, wrapping round the file, instead of playing a sound. */
	readonly seek?: { readonly by: number };
	/** A trim on the take's level, 1 as designed. */
	readonly volume?: number;
	/** The example or figure a sound round embeds for `fx`, by its name in `soundboard/trials.tsui`. */
	readonly example?: string;
};

/** A press of `control` plays nothing, even where it looks like a button. */
export type SilentSound = Shared & { readonly silent: true };

export type PageSound = UiSound | MomentSound | SilentSound;

/** One docs page's sounds; `page` is its path, or `*` for every page. */
export type PageSounds = { readonly page: string; readonly sounds: readonly PageSound[] };
