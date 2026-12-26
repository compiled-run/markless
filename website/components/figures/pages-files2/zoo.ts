import { answer, path } from './routes.ts';

export type Row = { readonly id: string; readonly label: string; readonly depth: number; readonly file: string };

/** The zoo site's files, in the order an editor lists them: folders first, then files by name. */
export const TREE: readonly Row[] = [
	{ id: 'pages/', label: 'pages', depth: 0, file: '' },
	{ id: 'animals/', label: 'animals', depth: 1, file: '' },
	{ id: 'animals/giraffes.tsui', label: 'giraffes.tsui', depth: 2, file: 'animals/giraffes.tsui' },
	{ id: 'animals/index.tsui', label: 'index.tsui', depth: 2, file: 'animals/index.tsui' },
	{ id: 'animals/lions.tsui', label: 'lions.tsui', depth: 2, file: 'animals/lions.tsui' },
	{ id: 'animals/penguins.tsui', label: 'penguins.tsui', depth: 2, file: 'animals/penguins.tsui' },
	{ id: '404.tsui', label: '404.tsui', depth: 1, file: '404.tsui' },
	{ id: 'index.tsui', label: 'index.tsui', depth: 1, file: 'index.tsui' },
	{ id: 'visit.tsui', label: 'visit.tsui', depth: 1, file: 'visit.tsui' },
];

const FILES = TREE.flatMap((row) => (row.file ? [row.file] : []));

const PAGES: Readonly<Record<string, { readonly title: string; readonly picture: string }>> = {
	'index.tsui': { title: 'City Zoo', picture: 'giraffe' },
	'visit.tsui': { title: 'Open 9 to 5, every day', picture: 'none' },
	'animals/index.tsui': { title: 'Our animals', picture: 'lion' },
	'animals/giraffes.tsui': { title: 'Giraffes', picture: 'giraffe' },
	'animals/lions.tsui': { title: 'Lions', picture: 'lion' },
	'animals/penguins.tsui': { title: 'Penguins', picture: 'penguin' },
	'404.tsui': { title: 'Not found', picture: 'lost' },
};

export const START = '/animals/penguins';

/** The file that answers what is typed, or 404.tsui when no file fits. */
export const fileFor = (typed: string) => answer(FILES, path(typed)).file ?? '404.tsui';

export const pageOf = (file: string) => PAGES[file] ?? { title: 'Not found', picture: 'lost' };

/** The folder the answering file sits in, as its row id: 'animals/' or 'pages/'. */
export const folderOf = (file: string) => (file.includes('/') ? file.slice(0, file.indexOf('/') + 1) : 'pages/');

export function say(typed: string, file: string) {
	const address = path(typed);
	if (file === '404.tsui') return `No file fits ${address}, so pages/404.tsui answers.`;
	return `${address} is answered by pages/${file}.`;
}
