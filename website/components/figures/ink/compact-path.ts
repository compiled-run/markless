// Frozen art spells its hand-drawn outlines in relative steps: the same points in about half the bytes.
const ARITY: Readonly<Record<string, number>> = { M: 2, L: 2, Q: 4, C: 6 };
const TOKEN = /([MLQCZ])|(-?\d+(?:\.\d+)?)|(\s+)|(.)/g;

/**
 * The same path with every point after the first written relative to the point before it. Any
 * string that is not plain absolute M/L/Q/C/Z path data comes back unchanged, and the first point
 * stays absolute so two compacted paths still join with `+`.
 */
export function compactPath(d: string): string {
	if (!d.startsWith('M')) return d;
	const tokens: { readonly command?: string; readonly number?: string }[] = [];
	let places = 0;
	for (const [, command, number, space, other] of d.matchAll(TOKEN)) {
		if (other !== undefined) return d;
		if (space !== undefined) continue;
		if (command !== undefined) tokens.push({ command });
		else {
			const dot = number!.indexOf('.');
			if (dot >= 0) places = Math.max(places, number!.length - dot - 1);
			tokens.push({ number });
		}
	}
	const scale = 10 ** places;
	const write = (value: number): string => {
		const digits = String(Math.abs(value)).padStart(places + 1, '0');
		const whole = digits.slice(0, digits.length - places);
		const fraction = digits.slice(digits.length - places).replace(/0+$/, '');
		const text = fraction ? (whole === '0' ? '' : whole) + '.' + fraction : whole;
		return value < 0 ? '-' + text : text;
	};
	let out = '';
	let last = '';
	let previous: string | null = null;
	let x = 0;
	let y = 0;
	let startX = 0;
	let startY = 0;
	let at = 0;
	const append = (value: string) => {
		const joins = previous === null || value.startsWith('-') || (value.startsWith('.') && previous.includes('.'));
		out += (joins ? '' : ' ') + value;
		previous = value;
	};
	while (at < tokens.length) {
		const command = tokens[at++]!.command;
		if (command === undefined) return d;
		if (command === 'Z') {
			out += 'z';
			last = 'z';
			previous = null;
			x = startX;
			y = startY;
			continue;
		}
		const size = ARITY[command]!;
		const args = tokens.slice(at, at + size);
		if (args.length !== size || args.some((arg) => arg.number === undefined)) return d;
		at += size;
		const values = args.map((arg) => Math.round(Number(arg.number) * scale));
		const letter = out === '' ? 'M' : command.toLowerCase();
		// After `m` the following pairs are taken as `l`; a repeated `m` would be too, so it is always spelled.
		if (!((letter === last && letter !== 'm') || (letter === 'l' && last === 'm'))) {
			out += letter;
			previous = null;
		}
		for (let index = 0; index < size; index += 2) {
			append(write(letter === 'M' ? values[index]! : values[index]! - x));
			append(write(letter === 'M' ? values[index + 1]! : values[index + 1]! - y));
		}
		x = values[size - 2]!;
		y = values[size - 1]!;
		if (command === 'M') {
			startX = x;
			startY = y;
		}
		last = letter;
	}
	return out;
}

/** Every path string in a frozen drawing, compacted; numbers and other strings are kept as they are. */
export function compactArt<T>(art: T): T {
	if (typeof art === 'string') return compactPath(art) as T;
	if (Array.isArray(art)) return art.map((item) => compactArt(item)) as T;
	if (art && typeof art === 'object')
		return Object.fromEntries(Object.entries(art).map(([key, value]) => [key, compactArt(value)])) as T;
	return art;
}
