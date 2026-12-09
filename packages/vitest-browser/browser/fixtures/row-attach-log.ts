// What each row behavior saw: `attach <name> <text>` when it ran, `cleanup <name> <text>` when its cleanup ran.
const log: string[] = [];

export function rowAttachLog(): string[] {
	return [...log];
}

export function resetRowAttachLog(): void {
	log.length = 0;
}

export function record(name: string) {
	return (host: Element) => {
		const text = host.textContent?.trim() ?? '';
		log.push(`attach ${name} ${text}`);
		return () => void log.push(`cleanup ${name} ${text}`);
	};
}

export type Row = { readonly id: string; readonly text: string; readonly n: number };
export const firstRows = (): Row[] => [{ id: 'a', text: 'A', n: 1 }, { id: 'b', text: 'B', n: 1 }];
export const withAdded = (rows: readonly Row[]): Row[] => [...rows, { id: 'c', text: 'C', n: 1 }];
export const withoutFirst = (rows: readonly Row[]): Row[] => rows.filter((row) => row.id !== 'a');
export const bumped = (rows: readonly Row[]): Row[] => rows.map((row) => (row.id === 'b' ? { ...row, n: row.n + 1 } : row));

export function seen(what: unknown, host: Element) {
	log.push(`attach seen ${String(what)} ${host.tagName}`);
}

export function mark(host: Element) {
	const text = host.textContent?.trim() ?? '';
	log.push(`attach mark ${text}`);
	return () => void log.push(`cleanup mark ${text}`);
}
