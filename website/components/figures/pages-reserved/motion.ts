// The gentle loops for the reserved-pages panels: each starts at rest and passes through rest every `rest` of a loop, so a stop can finish at the next rest instead of snapping.
type Loop = { readonly frames: Keyframe[]; readonly duration: number; readonly rest: number };

const soft = 'ease-in-out';

export const LOOPS = {
	head: {
		duration: 2800,
		rest: 0.5,
		frames: [
			{ transform: 'none', easing: soft },
			{ transform: 'translateX(-0.5%) rotate(-6deg)', easing: soft },
			{ transform: 'none', easing: soft },
			{ transform: 'translateX(0.5%) rotate(6deg)', easing: soft },
			{ transform: 'none' },
		],
	},
	mark: {
		duration: 2800,
		rest: 0.5,
		frames: [{ transform: 'none', easing: soft }, { transform: 'translateY(-1.8%)', easing: soft }, { transform: 'none', easing: soft }, { transform: 'translateY(-1.8%)', easing: soft }, { transform: 'none' }],
	},
	steam: {
		duration: 2600,
		rest: 1,
		frames: [
			{ transform: 'none', opacity: 1, easing: soft },
			{ transform: 'translateY(-3%)', opacity: 0, offset: 0.6, easing: 'linear' },
			{ transform: 'translateY(1.5%)', opacity: 0, offset: 0.65, easing: soft },
			{ transform: 'none', opacity: 1 },
		],
	},
	hazard: {
		duration: 2400,
		rest: 1,
		frames: [{ opacity: 0, easing: soft }, { opacity: 1, easing: soft }, { opacity: 0 }],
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
