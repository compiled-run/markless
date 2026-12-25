// While on, every page under pages/ui/ shows one sign instead of its content; the files on disk stay untouched.
import { DEPLOYED } from './deploy-cover.ts';

export const UI_WORK_IN_PROGRESS = true;

const UI_PAGES = '/pages/ui/';

/** The page a real `pages/ui/` page shows while the flag is on, or the source unchanged. */
export function coverUiPage(source: string, file: string, on: boolean = UI_WORK_IN_PROGRESS): string {
	if (!on || !file.endsWith('.mdx')) return source;
	const at = file.lastIndexOf(UI_PAGES);
	if (at < 0) return source;
	const rel = file.slice(at + UI_PAGES.length);
	if (rel.split('/').some((segment) => segment.startsWith('_'))) return source;
	return sign(rel.split('/').length + 1, '<UiWip />');
}

/** Pages a deploy shows the sign for; a checkout shows them as written. */
const UNFINISHED = ['router/deploying.mdx', 'tooling/', 'how-it-works/', 'contributing/', 'reference/', 'mascot.mdx'];
const FINISHED = ['contributing/history.mdx'];
const PAGES = '/pages/';

/** The sign in place of an unfinished page while `deployed` is on, or the source unchanged. */
export function coverUnfinishedPage(source: string, file: string, deployed: boolean = DEPLOYED): string {
	if (!deployed || !file.endsWith('.mdx')) return source;
	const at = file.lastIndexOf(PAGES);
	if (at < 0) return source;
	const rel = file.slice(at + PAGES.length);
	const segments = rel.split('/');
	if (segments.some((segment) => segment.startsWith('_'))) return source;
	if (FINISHED.includes(rel)) return source;
	if (!UNFINISHED.some((entry) => (entry.endsWith('/') ? rel.startsWith(entry) : rel === entry))) return source;
	return sign(segments.length, '<UiWip docs />');
}

function sign(depth: number, tag: string): string {
	const root = '../'.repeat(depth);
	return [
		`import SiteNavbar from '${root}components/docs/navbar/site-navbar.tsrx';`,
		`import Sidebar from '${root}components/docs/sidebar.tsrx';`,
		`import UiWip from '${root}components/docs/ui-wip.tsrx';`,
		'',
		'<SiteNavbar />',
		'<Sidebar />',
		'',
		'# Work in progress',
		'',
		tag,
		'',
	].join('\n');
}
