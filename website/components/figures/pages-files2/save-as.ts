import { addressOf, answer } from './routes.ts';

export const FOLDERS = ['pages', 'pages/repairs', 'pages/shop', 'components'] as const;
export type Where = (typeof FOLDERS)[number];

const THERE: readonly string[] = ['index.tsui', 'repairs/index.tsui', 'shop/index.tsui', '404.tsui'];

export const START_NAME = 'brakes';

export const cleaned = (typed: string) => typed.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9\-[\]]/g, '');

const inPages = (where: string) => where === 'pages' || where.startsWith('pages/');
const pagePath = (where: string, name: string) => (where === 'pages' ? '' : where.slice('pages/'.length) + '/') + name + '.tsui';

export const taken = (where: string, name: string) => inPages(where) && THERE.includes(pagePath(where, name));

/** The footer of the dialog: where the file goes and what address it will answer. */
export function willAnswer(where: string, name: string) {
	if (!name) return 'Type a name.';
	if (taken(where, name)) return `${where}/${name}.tsui is already there.`;
	if (!inPages(where)) return `${where}/${name}.tsui will not be a page.`;
	const address = addressOf(pagePath(where, name));
	return address ? `${where}/${name}.tsui will answer ${address}` : `The router refuses ${name}.tsui as a page name.`;
}

/** After a save, the browser opens the new file's address; what it shows there is decided by the matcher. */
export function opened(where: string, name: string) {
	if (!inPages(where) || taken(where, name)) return '';
	return addressOf(pagePath(where, name));
}

export function view(saved: readonly string[], address: string) {
	const file = answer([...THERE, ...saved], address).file;
	if (!file) return 'lost';
	if (file === 'index.tsui') return 'home';
	if (file.endsWith('/index.tsui')) return 'section';
	return file === '404.tsui' ? 'lost' : 'new';
}

export const fileOf = pagePath;
export const isPage = (where: string, name: string) => inPages(where) && !taken(where, name) && addressOf(pagePath(where, name)) !== '';
