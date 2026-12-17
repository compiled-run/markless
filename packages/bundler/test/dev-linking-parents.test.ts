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
		entry('/app/pages/approvals.tsrx', [
			'/app/components/proposals.tsrx',
			'/app/components/header.tsrx',
		]),
		entry('/app/components/proposals.tsrx', ['/app/components/proposal.tsrx']),
		entry('/app/components/proposal.tsrx', ['/app/components/quote.tsrx']),
		entry('/app/pages/jobs.tsrx', ['/app/components/header.tsrx']),
		// The same source compiled for another environment is one source.
		entry('/app/components/proposals.tsrx', ['/app/components/proposal.tsrx']),
	];

	expect(linkingParents(cache, '/app/components/proposal.tsrx').sort()).toEqual([
		'/app/components/proposals.tsrx',
		'/app/pages/approvals.tsrx',
	]);
	expect(linkingParents(cache, '/app/pages/jobs.tsrx')).toEqual([]);
});

test('a child resolved with a query suffix still names its source', () => {
	const cache = [
		entry('/app/pages/stalls.tsrx', ['/app/components/lantern.tsrx?markless-resume']),
	];

	expect(linkingParents(cache, '/app/components/lantern.tsrx')).toEqual([
		'/app/pages/stalls.tsrx',
	]);
});
