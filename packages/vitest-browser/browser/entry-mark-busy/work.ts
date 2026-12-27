let held: Promise<void> | undefined;
let free = () => {};

/** The saves waiting for `releaseSaves`. */
export const waiting = { saves: 0 };

/** Keeps every save open until `releaseSaves`, so what a test looks at while it runs cannot end before the look. */
export function holdSaves(): void {
	waiting.saves = 0;
	held = new Promise((resolve) => (free = resolve));
}

export function releaseSaves(): void {
	free();
	held = undefined;
}

/** How long a save takes, unless the test holds it. */
export function saving(ms: number): Promise<void> {
	if (!held) return new Promise((resolve) => setTimeout(resolve, ms));
	waiting.saves++;
	return held;
}
