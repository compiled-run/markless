import { expect, test } from 'vitest';
import { linkingParents } from '../src/dev-invalidation.ts';

const entry = (source: string, children: ReadonlyArray<string>) => ({
	source,
	resolvedChildren: children.map((child) => ({
		parent: source,
		specifier: `./${child.split('/').pop()}`,
		source: child,
		externalized: false,
	})),
});

// An edited row component changes what its list links, and so what the page linking the list claims.
test('an edit relinks every source that linked the edited one, at any depth, and nothing else', () => {
	const cache = [
		entry('/app/pages/approvals.tsui', [
			'/app/components/proposals.tsui',
			'/app/components/header.tsui',
		]),
		entry('/app/components/proposals.tsui', ['/app/components/proposal.tsui']),
		entry('/app/components/proposal.tsui', ['/app/components/quote.tsui']),
		entry('/app/pages/jobs.tsui', ['/app/components/header.tsui']),
		// The same source compiled for another environment is one source.
		entry('/app/components/proposals.tsui', ['/app/components/proposal.tsui']),
	];

	expect(linkingParents(cache, '/app/components/proposal.tsui').sort()).toEqual([
		'/app/components/proposals.tsui',
		'/app/pages/approvals.tsui',
	]);
	expect(linkingParents(cache, '/app/pages/jobs.tsui')).toEqual([]);
});

test('a child resolved with a query suffix still names its source', () => {
	const cache = [
		entry('/app/pages/stalls.tsui', ['/app/components/lantern.tsui?markless-resume']),
	];

	expect(linkingParents(cache, '/app/components/lantern.tsui')).toEqual([
		'/app/pages/stalls.tsui',
	]);
});
