// Frozen art can keep its outlines in a cached SVG file: the page then carries `<use href>` references instead of path data.
const PATH = /^M-?[\d.]/;

export interface Sprite<T> {
	/** The same drawing with every outline replaced by its `#id` in the sprite file. */
	readonly art: T;
	/** The sprite file: one `<path id>` per distinct outline, and nothing else. */
	readonly svg: string;
}

/**
 * Moves every path string of a frozen drawing into one SVG sprite. Strings under a key named in
 * `keep` stay path data: hit areas must be real shapes before the sprite has loaded.
 */
export function spriteArt<T>(art: T, keep: ReadonlySet<string> = new Set()): Sprite<T> {
	const outlined = new Set<string>();
	const scan = (value: unknown, key: string): void => {
		if (typeof value === 'string') {
			if (PATH.test(value)) outlined.add(key);
		} else if (Array.isArray(value)) for (const item of value) scan(item, key);
		else if (value && typeof value === 'object') for (const [name, item] of Object.entries(value)) scan(item, name);
	};
	scan(art, '');
	const ids = new Map<string, string>();
	const paths: string[] = [];
	const walk = (value: unknown, key: string): unknown => {
		if (typeof value === 'string') {
			if (keep.has(key)) return value;
			// An empty outline still needs a fragment: a <use> naming the bare file may draw the whole sprite.
			const blank = value === '' && outlined.has(key);
			if (!blank && !PATH.test(value)) return value;
			const d = value;
			let id = ids.get(d);
			if (id === undefined) {
				id = 'p' + ids.size.toString(36);
				ids.set(d, id);
				paths.push(`<path id="${id}" d="${d}"/>`);
			}
			return '#' + id;
		}
		if (Array.isArray(value)) return value.map((item) => walk(item, key));
		if (value && typeof value === 'object')
			return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, walk(item, name)]));
		return value;
	};
	const sprited = walk(art, '') as T;
	return { art: sprited, svg: `<svg xmlns="http://www.w3.org/2000/svg"><defs>\n${paths.join('\n')}\n</defs></svg>\n` };
}
