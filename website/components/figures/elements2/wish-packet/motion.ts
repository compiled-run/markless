// The snap: the stick bows under the press and quivers for a moment before it gives; with reduced motion it gives at once.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const bow = (): Keyframe[] =>
	calm()
		? []
		: [
				{ transform: 'none' },
				{ transform: 'translateY(1.5px) scaleY(1.06)', offset: 0.45 },
				{ transform: 'translateY(-1px) scaleY(0.97)', offset: 0.75 },
				{ transform: 'translateY(2px) scaleY(1.08)' },
			];

export const bowMs = () => (calm() ? 0 : 150);
