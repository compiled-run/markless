// The snap: the stick bends over between finger and thumb and gives; with reduced motion it gives at once.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const bend = (): Keyframe[] =>
	calm()
		? []
		: [
				{ transform: 'none' },
				{ transform: 'rotate(4deg) scaleY(0.99)', offset: 0.4 },
				{ transform: 'rotate(-2deg)', offset: 0.7 },
				{ transform: 'rotate(9deg) scaleY(0.98)' },
			];

export const bendMs = () => (calm() ? 0 : 160);
