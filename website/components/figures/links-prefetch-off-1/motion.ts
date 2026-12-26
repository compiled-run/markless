// The gentle loops for the caddie panels: each starts at rest and passes through rest every `rest` of a loop, so a stop can finish at the next rest instead of snapping.
type Loop = { readonly frames: Keyframe[]; readonly duration: number; readonly rest: number };

const soft = 'ease-in-out';

export const LOOPS = {
	arm: {
		duration: 2400,
		rest: 1,
		frames: [
			{ transform: 'none', easing: soft },
			{ transform: 'translate(-1.2%, 0.8%) rotate(-4deg)', offset: 0.35, easing: soft },
			{ transform: 'translate(-1.2%, 0.8%) rotate(-4deg)', offset: 0.6, easing: soft },
			{ transform: 'none' },
		],
	},
	glint: {
		duration: 2400,
		rest: 1,
		frames: [{ opacity: 0, easing: soft }, { opacity: 0, offset: 0.3, easing: soft }, { opacity: 1, offset: 0.45, easing: soft }, { opacity: 0, offset: 0.65 }, { opacity: 0 }],
	},
	brows: {
		duration: 2600,
		rest: 0.5,
		frames: [{ transform: 'none', easing: soft }, { transform: 'translateY(-1.3%)', easing: soft }, { transform: 'none', easing: soft }, { transform: 'translateY(-1.3%)', easing: soft }, { transform: 'none' }],
	},
	lock: {
		duration: 2600,
		rest: 0.5,
		frames: [
			{ transform: 'none', easing: soft },
			{ transform: 'rotate(10deg)', easing: soft },
			{ transform: 'none', easing: soft },
			{ transform: 'rotate(-10deg)', easing: soft },
			{ transform: 'none' },
		],
	},
} satisfies Record<string, Loop>;

export type LoopName = keyof typeof LOOPS;

const running = new WeakMap<Element, Animation>();

const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Starts the loop, or keeps a settling one going; `times` caps it, for a tap. */
export function play(el: Element, name: LoopName, times = Infinity) {
	if (still()) return;
	const now = running.get(el);
	if (now && now.playState === 'running') {
		now.effect?.updateTiming({ iterations: times === Infinity ? Infinity : Math.max(times, Number(now.effect.getComputedTiming().currentIteration ?? 0) + 1) });
		return;
	}
	const { frames, duration } = LOOPS[name];
	running.set(el, el.animate(frames, { duration, iterations: times }));
}

/** Lets the loop run on to its next rest pose, then stop. */
export function settle(el: Element, name: LoopName) {
	const now = running.get(el);
	const timing = now?.effect?.getComputedTiming();
	if (!now || !timing || now.playState !== 'running') return;
	const done = Number(timing.currentIteration ?? 0) + Number(timing.progress ?? 0);
	const step = LOOPS[name].rest;
	now.effect?.updateTiming({ iterations: Math.max(step, Math.ceil(done / step + 1e-6) * step) });
}
