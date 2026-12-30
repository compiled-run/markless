import { describe, expect, it } from 'vitest';
import { coverUiPage, coverUnfinishedPage } from './ui-cover.ts';
import { fillPageProps } from './page-props.ts';

const page = (path: string) => `/site/website/pages${path}`;
const source = "import Callout from '../../components/docs/callout.tsui';\n\n# select\n\n## Keyboard\n\nText.\n";

describe('coverUiPage', () => {
	it('swaps a UI page for the sign, with the navbar and sidebar the UI pages use', () => {
		const covered = coverUiPage(source, page('/ui/select.mdx'), true);
		expect(covered).not.toContain('Keyboard');
		expect(covered).toContain("import SiteNavbar from '../../components/docs/navbar/site-navbar.tsui';");
		expect(covered).toContain("import Sidebar from '../../components/docs/sidebar.tsui';");
		expect(covered).toContain("import UiWip from '../../components/docs/ui-wip.tsui';");
		expect(covered).toContain('\n# Work in progress\n\n<UiWip />\n');
		expect(covered.match(/^#/gm)).toHaveLength(1);
	});

	it('covers the UI index page too, and the tags still get its pathname', () => {
		const file = page('/ui/index.mdx');
		expect(fillPageProps(coverUiPage(source, file, true), file)).toContain('<Sidebar pathname="/ui" />');
	});

	it('leaves a trial page alone', () => {
		expect(coverUiPage(source, page('/ui/_playground-proof.mdx'), true)).toBe(source);
		expect(coverUiPage(source, page('/ui/_round/select.mdx'), true)).toBe(source);
	});

	it('leaves pages outside the UI section alone', () => {
		expect(coverUiPage(source, page('/concepts/state.mdx'), true)).toBe(source);
		expect(coverUiPage(source, page('/router/pages.mdx'), true)).toBe(source);
		expect(coverUiPage(source, page('/ui-notes.mdx'), true)).toBe(source);
		expect(coverUiPage(source, '/site/website/components/demos/ui/select/basic.tsui', true)).toBe(source);
	});

	it('leaves every page as written when the flag is off', () => {
		expect(coverUiPage(source, page('/ui/select.mdx'), false)).toBe(source);
		expect(coverUiPage(source, page('/ui/index.mdx'), false)).toBe(source);
	});
});

describe('coverUnfinishedPage', () => {
	it('covers every section after the router in a deploy', () => {
		for (const path of ['/tooling/testing.mdx', '/how-it-works/index.mdx', '/contributing/ci.mdx', '/reference/cli.mdx', '/mascot.mdx']) {
			const covered = coverUnfinishedPage(source, page(path), true);
			expect(covered).not.toContain('Keyboard');
			expect(covered).toContain('\n# Work in progress\n\n<UiWip docs />\n');
		}
		expect(coverUnfinishedPage(source, page('/tooling/testing.mdx'), true)).toContain("from '../../components/docs/ui-wip.tsui';");
		expect(coverUnfinishedPage(source, page('/mascot.mdx'), true)).toContain("from '../components/docs/ui-wip.tsui';");
	});

	it('leaves the router pages, the sections before, and History alone', () => {
		for (const path of ['/router/pages.mdx', '/router/middleware.mdx', '/router/deploying.mdx', '/router/deploying/cloudflare.mdx', '/concepts/state.mdx', '/index.mdx', '/tooling/_trial.mdx', '/contributing/history.mdx'])
			expect(coverUnfinishedPage(source, page(path), true)).toBe(source);
	});

	it('leaves every page as written in a checkout', () => {
		expect(coverUnfinishedPage(source, page('/tooling/testing.mdx'))).toBe(source);
		expect(coverUnfinishedPage(source, page('/reference/cli.mdx'), false)).toBe(source);
	});
});
