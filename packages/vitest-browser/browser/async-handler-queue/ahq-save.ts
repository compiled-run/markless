const shared = globalThis as {
	__heldSaves?: Array<{ readonly what: string; readonly answer: () => void }>;
};

export const heldSaves = () => (shared.__heldSaves ??= []);

export function heldSave(what: string): Promise<void> {
	return new Promise((answer) => heldSaves().push({ what, answer }));
}
