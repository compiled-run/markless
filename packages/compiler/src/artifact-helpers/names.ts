import { isIdentifierName } from '@markless/yuku/yuku/utils';

// JavaScript names take letters of any script, so `\w` and `\b` cut `été` and `名前` apart.
const NAME_CHARACTER = String.raw`[$\u200c\u200d\p{ID_Continue}]`;
export const NAME = String.raw`[$_\p{ID_Start}]${NAME_CHARACTER}*`;
const LEADING_NAME = new RegExp(`^\\s*(${NAME})`, 'u');
const NAMES = new RegExp(`(?<!${NAME_CHARACTER})${NAME}`, 'gu');
const ROOT_NAMES = new RegExp(`(?<!${NAME_CHARACTER}|\\.\\s*)${NAME}`, 'gu');
const ENDS_IN_NAME = new RegExp(`${NAME_CHARACTER}$`, 'u');
const STARTS_IN_NAME = new RegExp(`^${NAME_CHARACTER}`, 'u');

/** The name a source starts with: `user` for `user.name`. */
export function leadingName(source: string): string | undefined {
	return LEADING_NAME.exec(source)?.[1];
}

/** Every name a source spells, member names included. */
export const namesIn = (source: string): string[] => source.match(NAMES) ?? [];

/** Every name a source spells except those after a dot. */
export const rootNamesIn = (source: string): string[] => source.match(ROOT_NAMES) ?? [];

/** Where a source mentions a name as a name of its own, not as a member after a dot or a part of a longer name. */
export function mentionsOf(source: string, name: string): number[] {
	const found: number[] = [];
	for (let at = source.indexOf(name); at >= 0 && name; at = source.indexOf(name, at + name.length)) {
		const end = at + name.length;
		if (source[at - 1] !== '.' && standsAlone(source, at, end)) found.push(at);
	}
	return found;
}

export const mentionsName = (source: string, name: string): boolean =>
	isIdentifierName(name) && mentionsOf(source, name).length > 0;

/** Whether no letter of a longer name touches `source.slice(start, end)`. */
export function standsAlone(source: string, start: number, end: number): boolean {
	return (
		!ENDS_IN_NAME.test(source.slice(Math.max(0, start - 2), start)) &&
		!STARTS_IN_NAME.test(source.slice(end, end + 2))
	);
}

/** One member step as source: `.name`, or `["a-b"]` for a key that is not a name. */
export const memberStep = (key: string): string =>
	isIdentifierName(key) ? `.${key}` : `[${JSON.stringify(key)}]`;
