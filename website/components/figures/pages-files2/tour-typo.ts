import { addressOf, answer } from './routes.ts';

export const TYPO = 'tuor';
/** The address on every poster, which fans type. */
export const POSTER = '/tour';

/** A file name as an editor would keep it: lower case, dashes for spaces, no slashes. */
export const cleaned = (typed: string) => typed.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9\-[\].]/g, '');

const files = (name: string) => ['index.tsui', name + '.tsui', 'tickets.tsui', '404.tsui'];

const TAKEN = ['index', 'tickets', '404'];

/** What the browser shows at /tour: the tour page, not found, a name already used, or the build's own error when the router refuses the files. */
export function shown(name: string) {
	if (TAKEN.includes(name)) return { view: 'taken', error: '' };
	const { file, error } = answer(files(name), POSTER);
	if (error) return { view: 'error', error };
	return { view: file === name + '.tsui' ? 'tour' : 'lost', error: '' };
}

export function answers(name: string) {
	if (!name) return 'is not a page yet';
	const address = addressOf(name + '.tsui');
	return address ? 'answers ' + address : 'is not a page';
}

export function say(name: string) {
	const { view, error } = shown(name);
	if (view === 'error') return `The build stops: ${error}`;
	if (view === 'taken') return `A file called ${name}.tsui is already in pages/.`;
	if (view === 'tour') return `The file is ${name}.tsui, so /tour shows the tour dates.`;
	return `The file is ${name}.tsui, so /tour is still not found.`;
}
