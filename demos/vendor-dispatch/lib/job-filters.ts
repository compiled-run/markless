const filterNames = ['state', 'trade', 'siteId'] as const;

export type FilterName = (typeof filterNames)[number];

export function chosenFilters(url: URL): string {
	const chosen = new URLSearchParams();
	for (const name of filterNames) {
		const value = url.searchParams.get(name);
		if (value) chosen.set(name, value);
	}
	return chosen.toString();
}

export function chosenFilter(url: URL, name: FilterName): string {
	return url.searchParams.get(name) ?? '';
}
