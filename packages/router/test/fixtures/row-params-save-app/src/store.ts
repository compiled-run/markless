export type Data = { owner: { username: string }; items: Array<{ id: string; title: string }> };
const g = globalThis as unknown as { items?: Data['items'] };
export const items = (g.items ??= [{ id: 'a', title: 'Alpha' }]);
export async function load(): Promise<Data> {
	if (import.meta.env.SSR) return { owner: { username: 'kody' }, items: [...items] };
	return (await fetch('/api/items')).json();
}
