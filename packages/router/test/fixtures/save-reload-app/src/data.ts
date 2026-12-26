import type { Task } from './store.ts';

const ask = async <T>(name: string, read: (store: { tasks: Task[] }) => T): Promise<T> => {
	if (import.meta.env.SSR) return read((await import('./store.ts')).store());
	const response = await fetch(`/api/${name}`);
	if (!response.ok) throw new Error(`${name} failed`);
	return response.json() as Promise<T>;
};

export const loadMember = () => ask('member', () => ({ id: 1, name: 'Ada', admin: true }));
export const loadTasks = (memberId: number) => ask(`tasks?member=${memberId}`, ({ tasks }) => tasks);
export const loadCount = (memberId: number) =>
	ask(`count?member=${memberId}`, ({ tasks }) => ({ done: tasks.filter((task) => task.done).length }));

export async function toggleTask(id: number): Promise<void> {
	await fetch(`/api/toggle?id=${id}`, { method: 'POST' });
}
