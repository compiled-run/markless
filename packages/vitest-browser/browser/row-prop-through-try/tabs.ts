export function tabHref(address: string, tab: string): string {
	const url = new URL(address, 'http://local');
	if (tab === 'overview') url.searchParams.delete('tab');
	else url.searchParams.set('tab', tab);
	return url.pathname + url.search;
}
