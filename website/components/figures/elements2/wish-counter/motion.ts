// The snap: your thumb pushes the stick back through the cellophane until it gives; with reduced motion it gives at once.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const flex = (): Keyframe[] =>
	calm()
		? []
		: [
				{ transform: 'none' },
				{ transform: 'scale(0.96) translateY(1px)', offset: 0.7 },
				{ transform: 'scale(0.95) rotate(-3deg)' },
			];

export const flexMs = () => (calm() ? 0 : 140);
