/** A plain store: a watcher hears its name at once and keeps hearing until it stops. */
const watchers = new Set<(name: string) => void>();

export const feed = {
	watch(name: string, heard: (name: string) => void): () => void {
		watchers.add(heard);
		heard(name);
		return () => {
			watchers.delete(heard);
		};
	},
	get watching(): number {
		return watchers.size;
	},
};
