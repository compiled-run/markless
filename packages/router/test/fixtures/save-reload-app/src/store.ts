export type Task = { readonly id: number; readonly title: string; readonly done: boolean };
type Store = { tasks: Task[] };

const holder = globalThis as { __saveReloadStore?: Store };

export const store = (): Store =>
	(holder.__saveReloadStore ??= {
		tasks: ['Water plants', 'Post letter', 'Buy bread'].map((title, index) => ({ id: index + 1, title, done: false })),
	});
