type Loaders = typeof import('./fns/arm-code.ts').loaders;

// Pages without an `@if`, `@switch` or `@try` never name the code that draws arms; a compiled module that has one fills this.
export const armCode: Partial<Loaders> = {};

export function loadArmCode<K extends keyof Loaders>(part: K): ReturnType<Loaders[K]> {
	const load = armCode[part] as Loaders[K] | undefined;
	if (!load) throw new Error('MARKLESS_ARM_CODE_MISSING: no compiled module installed it');
	return load() as ReturnType<Loaders[K]>;
}
