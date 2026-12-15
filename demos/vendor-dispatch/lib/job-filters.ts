const filterNames = ['state', 'trade', 'siteId'] as const;

export type FilterName = (typeof filterNames)[number];

export function chosenFilter(url: URL, name: FilterName): string {
	return url.searchParams.get(name) ?? '';
}

export function isFiltered(url: URL): boolean {
	return filterNames.some((name) => chosenFilter(url, name) !== '');
}

export function listQuery(url: URL): string {
	const query = chosenFilters(url);
	const before = url.searchParams.get('before');
	if (before !== null) query.set('before', before);
	return query.toString();
}

export function olderAddress(url: URL, nextBefore: number | null): string | null {
	if (nextBefore === null) return null;
	const query = chosenFilters(url);
	query.set('before', String(nextBefore));
	return `/?${query}`;
}

export function newestAddress(url: URL): string | null {
	if (!url.searchParams.has('before')) return null;
	return `/?${chosenFilters(url)}`;
}

function chosenFilters(url: URL): URLSearchParams {
	const query = new URLSearchParams();
	for (const name of filterNames) {
		const value = chosenFilter(url, name);
		if (value !== '') query.set(name, value);
	}
	return query;
}
