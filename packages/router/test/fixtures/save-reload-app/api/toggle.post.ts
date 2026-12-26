import { store } from '../src/store.ts';

export default ({ url }: { url: URL | string }) => {
	const id = Number(new URL(url).searchParams.get('id'));
	const all = store();
	all.tasks = all.tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task));
	return Response.json({ saved: id });
};
