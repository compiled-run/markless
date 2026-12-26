// The give: the stick jolts down as it breaks; with reduced motion it breaks at once.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const jolt = (): Keyframe[] =>
	calm()
		? []
		: [
				{ transform: 'none' },
				{ transform: 'translateY(3px)', offset: 0.4 },
				{ transform: 'translateY(1px)' },
			];

export const joltMs = () => (calm() ? 0 : 90);
