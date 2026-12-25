import { addressOf, answer } from './routes.ts';

export type Folder = 'components' | 'pages';
export type File = { readonly name: string; readonly folder: Folder };

export const START: readonly File[] = [
	{ name: 'navbar.tsrx', folder: 'components' },
	{ name: 'plant-card.tsrx', folder: 'components' },
	{ name: 'index.tsrx', folder: 'pages' },
	{ name: 'plants.tsrx', folder: 'pages' },
];

const VIEWS: Readonly<Record<string, string>> = {
	'index.tsrx': 'home',
	'plants.tsrx': 'plants',
	'navbar.tsrx': 'navbar',
	'plant-card.tsrx': 'card',
};

/** Moves one file to the other folder. */
export const moved = (files: readonly File[], name: string): File[] =>
	files.map((file) => (file.name === name ? { name, folder: file.folder === 'pages' ? 'components' : 'pages' } : file));

export const folderOf = (files: readonly File[], name: string) => files.find((file) => file.name === name)?.folder;

/** What the browser shows at `address`: the view of the file in pages/ that answers it, or not found. */
export function view(files: readonly File[], address: string) {
	const pages = [...files.filter((file) => file.folder === 'pages').map((file) => file.name), '404.tsrx'];
	const file = answer(pages, address).file;
	return file ? (VIEWS[file] ?? 'lost') : 'lost';
}

export const opened = addressOf;

const TITLES: Readonly<Record<string, string>> = { home: 'Fern & Co.', plants: 'Our plants', navbar: '', card: 'Monstera, $24', lost: 'Not found' };

export const titleOf = (shown: string) => TITLES[shown] ?? '';

export function say(files: readonly File[], name: string) {
	const folder = folderOf(files, name);
	if (folder === 'pages') return `${name} is in pages/, so ${addressOf(name)} is a page now, and the browser opens it.`;
	return `${name} is back in components/. It is not a page any more.`;
}

/** A drop lands in pages/ when the pointer is at or below the top of the pages folder. */
export const dropFolder = (pointerY: number, pagesTop: number): Folder => (pointerY >= pagesTop ? 'pages' : 'components');
