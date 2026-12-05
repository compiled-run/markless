export type User = { id: string; username: string; name: string | null; imageKey: string | null };
const all: User[] = [
	{ id: 'a', username: 'kody', name: 'Kody', imageKey: null },
	{ id: 'b', username: 'kodi', name: null, imageKey: 'b.png' },
];
export async function loadUsers(term: string): Promise<User[]> {
	await new Promise((r) => setTimeout(r, 20));
	return all.filter((user) => user.username.includes(term));
}
export const imageSrc = (key: string | null) => (key ? `/img/${key}` : '/img/user.png');
