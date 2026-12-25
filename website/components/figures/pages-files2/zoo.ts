import { answer, path } from './routes.ts';

export type Row = { readonly id: string; readonly label: string; readonly depth: number; readonly file: string };

/** The zoo site's files, in the order an editor lists them: folders first, then files by name. */
export const TREE: readonly Row[] = [
	{ id: 'pages/', label: 'pages', depth: 0, file: '' },
	{ id: 'animals/', label: 'animals', depth: 1, file: '' },
	{ id: 'animals/giraffes.tsrx', label: 'giraffes.tsrx', depth: 2, file: 'animals/giraffes.tsrx' },
	{ id: 'animals/index.tsrx', label: 'index.tsrx', depth: 2, file: 'animals/index.tsrx' },
	{ id: 'animals/lions.tsrx', label: 'lions.tsrx', depth: 2, file: 'animals/lions.tsrx' },
	{ id: 'animals/penguins.tsrx', label: 'penguins.tsrx', depth: 2, file: 'animals/penguins.tsrx' },
	{ id: '404.tsrx', label: '404.tsrx', depth: 1, file: '404.tsrx' },
	{ id: 'index.tsrx', label: 'index.tsrx', depth: 1, file: 'index.tsrx' },
	{ id: 'visit.tsrx', label: 'visit.tsrx', depth: 1, file: 'visit.tsrx' },
];

const FILES = TREE.flatMap((row) => (row.file ? [row.file] : []));

const PAGES: Readonly<Record<string, { readonly title: string; readonly picture: string }>> = {
	'index.tsrx': { title: 'City Zoo', picture: 'giraffe' },
	'visit.tsrx': { title: 'Open 9 to 5, every day', picture: 'none' },
	'animals/index.tsrx': { title: 'Our animals', picture: 'lion' },
	'animals/giraffes.tsrx': { title: 'Giraffes', picture: 'giraffe' },
	'animals/lions.tsrx': { title: 'Lions', picture: 'lion' },
	'animals/penguins.tsrx': { title: 'Penguins', picture: 'penguin' },
	'404.tsrx': { title: 'Not found', picture: 'lost' },
};

export const START = '/animals/penguins';

/** The file that answers what is typed, or 404.tsrx when no file fits. */
export const fileFor = (typed: string) => answer(FILES, path(typed)).file ?? '404.tsrx';

export const pageOf = (file: string) => PAGES[file] ?? { title: 'Not found', picture: 'lost' };

/** The folder the answering file sits in, as its row id: 'animals/' or 'pages/'. */
export const folderOf = (file: string) => (file.includes('/') ? file.slice(0, file.indexOf('/') + 1) : 'pages/');

export function say(typed: string, file: string) {
	const address = path(typed);
	if (file === '404.tsrx') return `No file fits ${address}, so pages/404.tsrx answers.`;
	return `${address} is answered by pages/${file}.`;
}
