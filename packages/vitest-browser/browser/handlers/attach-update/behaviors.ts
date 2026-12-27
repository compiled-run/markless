export type Note = {
	readonly name: string;
	readonly kind: 'setup' | 'update' | 'cleanup';
	readonly values: ReadonlyArray<unknown>;
	readonly text: string | null | undefined;
	readonly frame: number;
};
type Log = { __attachNotes?: Note[]; __attachFrame?: number };

export function notes(): Note[] {
	return ((globalThis as Log).__attachNotes ??= []);
}

function note(name: string, kind: Note['kind'], values: ReadonlyArray<unknown>): void {
	notes().push({
		name,
		kind,
		values,
		text: document.querySelector('[data-text]')?.textContent,
		frame: (globalThis as Log).__attachFrame ?? 0,
	});
}

export const tracked = (color: string, size: number) => (element: HTMLElement) => {
	note('tracked', 'setup', [color, size]);
	return {
		updates: 0,
		update(nextColor: string, nextSize: number) {
			this.updates += 1;
			element.dataset.color = nextColor;
			note('tracked', 'update', [nextColor, nextSize, this.updates]);
		},
		cleanup() {
			note('tracked', 'cleanup', []);
		},
	};
};

export const plain = (color: string) => () => {
	note('plain', 'setup', [color]);
	return () => note('plain', 'cleanup', []);
};

export const nothing = (color: string) => () => {
	note('nothing', 'setup', [color]);
};

export const updateOnly = (color: string) => () => {
	note('updateOnly', 'setup', [color]);
	return { update: (next: string) => note('updateOnly', 'update', [next]) };
};

export const cleanupOnly = (color: string) => () => {
	note('cleanupOnly', 'setup', [color]);
	return { cleanup: () => note('cleanupOnly', 'cleanup', []) };
};

export const row = (item: string, color: string) => () => {
	note(`row:${item}`, 'setup', [item, color]);
	return {
		update: (nextItem: string, nextColor: string) =>
			note(`row:${item}`, 'update', [nextItem, nextColor]),
		cleanup: () => note(`row:${item}`, 'cleanup', []),
	};
};
