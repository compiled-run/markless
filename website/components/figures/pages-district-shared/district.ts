// One file, pages/district/[number].tsui, answers every /district/<n>; it sets status 404 itself when the number is not a district.
import { match } from '../pages-files2/routes.ts';

export const FILES = ['index.tsui', 'district/[number].tsui', '404.tsui'] as const;
export const PAGE_FILE = 'district/[number].tsui';

export const TRADES: Readonly<Record<string, string>> = {
	'1': 'Luxury goods',
	'2': 'Masonry',
	'3': 'Electronics',
	'4': 'Fishing',
	'5': 'Power',
	'6': 'Transport',
	'7': 'Lumber',
	'8': 'Textiles',
	'9': 'Grain',
	'10': 'Livestock',
	'11': 'Orchards',
	'12': 'Coal',
};

const LINES: Readonly<Record<string, string>> = {
	'1': 'Fine things, made to be admired.',
	'2': 'Stone, cut square and stacked.',
	'3': 'Circuit boards, soldered by hand.',
	'4': 'Nets mended every morning.',
	'5': 'Keeps every light on.',
	'6': 'Trains, and the people who fix them.',
	'7': 'Trees in, planks out.',
	'8': 'Cloth by the mile.',
	'9': 'Wheat as far as you can see.',
	'10': 'Cows, sheep and their paperwork.',
	'11': 'Apples, pears and a lot of ladders.',
	'12': 'Coal, dug and sent by train.',
};

export const NUMBERS = Object.keys(TRADES);

export const addressOf = (number: string) => '/district/' + number;

export type Answer = {
	readonly address: string;
	/** The file in pages/ the router picks, or '404.tsui' when none fits. */
	readonly file: string;
	readonly number: string;
	readonly trade: string;
	readonly line: string;
	readonly status: 200 | 404;
};

/** What the site answers at `address`: the router's own matcher picks the file, and the district page sets 404 for a number it does not have. */
export function visit(address: string): Answer {
	const { file, params } = match(FILES, address);
	const number = params.number ?? '';
	if (file === PAGE_FILE) {
		const trade = TRADES[number] ?? '';
		return { address, file, number, trade, line: LINES[number] ?? '', status: trade ? 200 : 404 };
	}
	if (file === 'index.tsui') return { address, file, number, trade: '', line: '', status: 200 };
	return { address, file: '404.tsui', number, trade: '', line: '', status: 404 };
}

/** The heading the user reads on that page. */
export function heading(answer: Answer): string {
	if (answer.trade) return 'District ' + answer.number;
	if (answer.file === PAGE_FILE) return 'There is no District ' + answer.number + '.';
	if (answer.file === 'index.tsui') return 'The twelve districts';
	return 'No such page.';
}

/** The one sentence the live region says after a visit. */
export function said(answer: Answer): string {
	const name = answer.file === PAGE_FILE ? 'District ' + answer.number : answer.address;
	return answer.status === 200 ? `${name}: ${answer.trade}, status 200.` : `${name}: not found, status 404.`;
}

/** A number the user typed or stepped to, kept to what an address part can hold. */
export function cleanNumber(typed: string): string {
	return typed.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 12);
}

/** One step up or down from `number`, staying at 0 or above; a word steps back to 12. */
export function step(number: string, by: 1 | -1): string {
	const n = /^\d+$/.test(number) ? Number(number) : 13;
	return String(Math.max(0, Math.min(99, n + by)));
}
