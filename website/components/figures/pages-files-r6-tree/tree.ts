// The router's own manifest and matcher decide which file answers an address; the tree is only where the files sit.
import { buildRouteManifestFromFileIds, matchRouteManifest } from '@markless/router';

export type Place = 'root' | 'shop' | 'loose';
export type Id = 'home' | 'about' | 'missing' | 'error' | 'broken' | 'hats' | 'boots' | 'front' | 'sale';

export interface File {
	readonly id: Id;
	readonly name: string;
	readonly place: Place;
	/** Where a loose file lies on the paper, in scene units; unused in the tree. */
	readonly x: number;
	readonly y: number;
}

/** What each file's page shows, whatever it is called and wherever it sits. */
export const PAGES: readonly { readonly id: Id; readonly title: string; readonly line: string }[] = [
	{ id: 'home', title: 'Hat & Co.', line: 'Hats since Tuesday.' },
	{ id: 'about', title: 'About us', line: 'Two friends, one hat. We take turns.' },
	{ id: 'missing', title: 'Not found', line: '' },
	{ id: 'error', title: 'Oops', line: 'We dropped the hat. Try again.' },
	{ id: 'hats', title: 'Hats (1)', line: 'Ask nicely.' },
	{ id: 'boots', title: 'Boots', line: 'Left foot only.' },
	{ id: 'front', title: 'The shop', line: "Hats. That's the list." },
	{ id: 'sale', title: 'Sale!', line: '10% off the hat.' },
];

export const START: readonly File[] = [
	{ id: 'home', name: 'index', place: 'root', x: 0, y: 0 },
	{ id: 'about', name: 'about', place: 'root', x: 0, y: 0 },
	{ id: 'missing', name: '404', place: 'root', x: 0, y: 0 },
	{ id: 'error', name: '500', place: 'root', x: 0, y: 0 },
	{ id: 'broken', name: 'broken', place: 'root', x: 0, y: 0 },
	{ id: 'hats', name: 'hats', place: 'shop', x: 0, y: 0 },
	{ id: 'boots', name: 'boots', place: 'loose', x: 4, y: 121 },
	{ id: 'front', name: 'index', place: 'loose', x: 40, y: 124 },
	{ id: 'sale', name: 'sale', place: 'loose', x: 76, y: 120 },
];

export const FIRST_ADDRESS = '/shop/hats';
export const LONGEST_NAME = 8;

/** Rows are 10 units tall from y 6; the tree takes the left of the scene, the window x 96 to 198, loose files lie below y 120. */
export const TOP = 6;
export const ROW = 10;
const TREE_RIGHT = 90;
const WINDOW_LEFT = 94;
const WINDOW_BOTTOM = 98;
const LOOSE_TOP = 120;
const LOOSE_W = 26;
const LOOSE_H = 24;
const LOOSE_GAP = 32;
export const SCENE_H = 150;

export const fileOf = (file: File) => `pages/${file.place === 'shop' ? 'shop/' : ''}${file.name}.tsrx`;
const inPages = (files: readonly File[]) => files.filter((file) => file.place !== 'loose');
const byName = (a: File, b: File) => a.name.localeCompare(b.name);

/** The tree's rows as an explorer lists them: pages, then the shop folder and its files, then the files beside it, each by name. */
export function rowsOf(files: readonly File[]) {
	const shop = files.filter((file) => file.place === 'shop').sort(byName);
	const root = files.filter((file) => file.place === 'root').sort(byName);
	const rows = new Map<Id, number>();
	shop.forEach((file, at) => rows.set(file.id, 2 + at));
	root.forEach((file, at) => rows.set(file.id, 2 + shop.length + at));
	return { rows, shop: shop.length, count: 2 + shop.length + root.length };
}

export interface Answer {
	readonly id: Id | '';
	readonly found: boolean;
	readonly status: 200 | 404 | 500;
}

/** The one page that throws while it is prepared, whatever it is called and wherever it sits. */
export const BROKEN: Id = 'broken';

/** What answers `address`: the file whose route fits, pages/500.tsrx when that page throws, pages/404.tsrx when none fits, else the router's bare text. */
export function answer(files: readonly File[], address: string): Answer {
	const tree = inPages(files);
	const manifest = buildRouteManifestFromFileIds(tree.map(fileOf));
	const match = matchRouteManifest(address, manifest);
	const idOf = (file: string | undefined): Id | '' => tree.find((one) => fileOf(one) === file)?.id ?? '';
	if (!match) return { id: idOf(manifest.statusPages.notFound), found: false, status: 404 };
	const id = idOf(match.route.file);
	if (id === BROKEN) return { id: idOf(manifest.statusPages.error), found: true, status: 500 };
	return { id, found: true, status: 200 };
}

/** The bare text the router sends when the status page's file is missing. */
export const bareText = (status: number) => (status === 500 ? 'Internal Server Error' : 'Not found');

/** Whether a file in pages is the 404 or the 500 page. */
export const isStatusPage = (file: File) => file.place === 'root' && (file.name === '404' || file.name === '500');

/** The address of the page that throws, or '' while it is out of pages. */
export const brokenAddress = (files: readonly File[]) => addressOf(fileById(files, BROKEN));

/** The address a file in pages answers, or '' for a loose file or a status page such as 404.tsrx. */
export function addressOf(file: File): string {
	if (file.place === 'loose') return '';
	return buildRouteManifestFromFileIds([fileOf(file)]).routes[0]?.pathname ?? '';
}

/** An address no file answers, for opening 404.tsrx. */
export function strayAddress(files: readonly File[]): string {
	for (const address of ['/socks', '/shop/socks', '/nope'])
		if (!answer(files, address).found) return address;
	return '/no-such-page';
}

/** Why `file` cannot become `next`, or '' when the router takes it. */
export function refusal(files: readonly File[], next: File): string {
	if (next.place === 'loose') return roomAt(files, next) ? '' : 'No room left on the paper';
	const folder = next.place === 'shop' ? 'shop' : 'pages';
	if (files.some((other) => other.id !== next.id && other.place === next.place && other.name === next.name))
		return `${folder} already has ${next.name}.tsrx`;
	try {
		buildRouteManifestFromFileIds(inPages(files.map((file) => (file.id === next.id ? next : file))).map(fileOf));
		return '';
	} catch (error) {
		const message = error instanceof Error ? error.message : '';
		if (message.includes('Nested status pages')) return `${next.name}.tsrx only works in pages`;
		if (message.includes('Route conflict')) return `${addressOf(next)} would have two files`;
		return 'The router refuses it';
	}
}

/** Where a file dropped at `x`, `y` goes: into a folder, back where it was (dropped on the window), or onto the paper. */
export function dropAt(files: readonly File[], x: number, y: number, id?: Id): { readonly place: Place | 'back'; readonly x: number; readonly y: number } {
	const { shop, count } = rowsOf(files);
	if (x < TREE_RIGHT && y < TOP + (count + 1) * ROW && y < LOOSE_TOP) {
		const row = Math.floor((y - TOP) / ROW);
		return { place: row >= 1 && row <= 1 + shop ? 'shop' : 'root', x: 0, y: 0 };
	}
	if (x >= WINDOW_LEFT && y < WINDOW_BOTTOM) return { place: 'back', x: 0, y: 0 };
	const others = files.filter((file) => file.place === 'loose' && file.id !== id);
	return { place: 'loose', x: clearOf(others, clamp(x - LOOSE_W / 2, 0, 200 - LOOSE_W)), y: clamp(y - LOOSE_H / 2, LOOSE_TOP, SCENE_H - LOOSE_H) };
}

const clearAt = (others: readonly File[], at: number) => at >= 0 && at <= 200 - LOOSE_W && !others.some((file) => Math.abs(file.x - at) < LOOSE_GAP);

/** Whether `next` lies on the paper clear of the other loose files, or where it already lay. */
function roomAt(files: readonly File[], next: File): boolean {
	const now = fileById(files, next.id);
	if (now.place === 'loose' && now.x === next.x) return true;
	return clearAt(files.filter((file) => file.place === 'loose' && file.id !== next.id), next.x);
}

/** The spot nearest `x` where a loose file and its name sit clear of the others, or `x` when the paper is full. */
function clearOf(others: readonly File[], x: number): number {
	const free = (at: number) => clearAt(others, at);
	for (let step = 0; step <= 200; step += 2) {
		if (free(x + step)) return x + step;
		if (free(x - step)) return x - step;
	}
	return x;
}

/** A free spot on the paper for a file the keyboard takes out of pages. */
export function freeSpot(files: readonly File[]): { readonly x: number; readonly y: number } {
	for (let slot = 0; slot < 7; slot++) {
		const x = 4 + slot * 28;
		if (!files.some((file) => file.place === 'loose' && Math.abs(file.x - x) < LOOSE_GAP)) return { x, y: 122 };
	}
	return { x: 4, y: 124 };
}

/** One step deeper (paper, pages, shop) or out again, for the arrow keys. */
export function stepPlace(place: Place, deeper: boolean): Place {
	const order: readonly Place[] = ['loose', 'root', 'shop'];
	const at = order.indexOf(place) + (deeper ? 1 : -1);
	return order[Math.max(0, Math.min(2, at))] ?? place;
}

/** What the reader types as a file name: small letters, numbers and -. */
export function named(typed: string): string {
	let out = '';
	for (const char of typed.toLowerCase())
		if ((char >= 'a' && char <= 'z') || (char >= '0' && char <= '9') || char === '-') out += char;
	return out.slice(0, LONGEST_NAME);
}

/** What the reader types in the address bar: one leading slash, small letters, numbers, - and /. */
export function tidy(typed: string): string {
	let out = '/';
	for (const char of typed.toLowerCase()) {
		const fits = (char >= 'a' && char <= 'z') || (char >= '0' && char <= '9') || char === '-' || char === '/';
		if (fits && !(char === '/' && out.endsWith('/'))) out += char;
	}
	return out.slice(0, 18);
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export const IDS: readonly Id[] = START.map((file) => file.id);
export const fileById = (files: readonly File[], id: Id): File => files.find((file) => file.id === id) ?? START[0]!;

/** Where a file is drawn: its row in the tree, or where it lies on the paper; `dx`, `dy` while it is held. */
export function placeStyle(files: readonly File[], id: Id, dx: number, dy: number): string {
	const file = fileById(files, id);
	if (file.place === 'loose') return `--x: ${file.x}; --y: ${file.y}; --dx: ${dx}; --dy: ${dy}`;
	const row = rowsOf(files).rows.get(id) ?? 0;
	return `--x: ${file.place === 'shop' ? 19 : 11}; --y: ${TOP + row * ROW}; --dx: ${dx}; --dy: ${dy}`;
}

/** The yellow under the folder a held file would land in. */
export function washStyle(files: readonly File[], over: string): string {
	const { shop, count } = rowsOf(files);
	if (over === 'shop') return `--top: ${TOP + ROW - 1}; --tall: ${(1 + shop) * ROW + 2}`;
	return `--top: ${TOP - 1}; --tall: ${count * ROW + 2}`;
}

/** The indent guides: under pages down to its last row, under shop down to its last file. */
export function guideStyle(files: readonly File[]): string {
	const { shop, count } = rowsOf(files);
	const lastRoot = count > 2 + shop ? count - 1 : 1;
	return `--root: ${(lastRoot - 1) * ROW + 2}; --shop: ${shop > 0 ? (shop - 1) * ROW + 2 : 0}`;
}

/** Where the rename field and the refusal note sit: over the file's name. */
export function nameSpot(files: readonly File[], id: Id): string {
	const file = fileById(files, id);
	if (file.place === 'loose') return `--nx: ${file.x - 4}; --ny: ${file.y + 15}; --nw: 34`;
	const row = rowsOf(files).rows.get(id) ?? 0;
	return `--nx: ${(file.place === 'shop' ? 19 : 11) + 6.5}; --ny: ${TOP + row * ROW + 0.5}; --nw: 36`;
}

/** Where the note sits for a name the router or the folder refused: just under the rename field. */
export function underName(files: readonly File[], id: Id): string {
	const file = fileById(files, id);
	if (file.place === 'loose') return `--nx: ${file.x - 4}; --ny: ${file.y - 9}`;
	const row = rowsOf(files).rows.get(id) ?? 0;
	return `--nx: ${(file.place === 'shop' ? 19 : 11) + 7}; --ny: ${TOP + (row + 1) * ROW - 1}`;
}

/** Where the note sits for a folder that refused a file. */
export const folderSpot = (place: Place) => (place === 'loose' ? `--nx: 4; --ny: ${LOOSE_TOP - 12}` : `--nx: ${place === 'shop' ? 33 : 28}; --ny: ${TOP + (place === 'shop' ? ROW : 0)}`);
