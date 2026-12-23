// Named timers for the store: a shared() store cannot keep a timer handle, neither beside its state nor at module scope.
const pending = new Map<string, ReturnType<typeof setTimeout>>();

export function cancelLater(name: string): void {
	clearTimeout(pending.get(name));
	pending.delete(name);
}

/** Runs `task` after `ms`; a second call under the same name replaces the first. */
export function later(name: string, ms: number, task: () => void): void {
	cancelLater(name);
	pending.set(name, setTimeout(task, ms));
}
