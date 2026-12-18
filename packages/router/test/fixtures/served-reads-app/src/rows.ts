// Each unread field holds a marker spelled at run time, so it can only reach a response as served data.
export type Row = {
	readonly id: number;
	readonly name: string;
	readonly email: string;
	readonly passwordHash: string;
};

const marker = (what: string) => ['UNREAD', 'MARKER', what].join('_');

function serverRow(id: number, name: string): Row {
	return {
		id,
		name,
		email: `${name.toLowerCase()}@example.test`,
		passwordHash: marker(`HASH_${name}`),
	};
}

// The browser half never runs before a click in these pages; if it did, the page would show its rows.
const browserRow = (id: number): Row => ({
	id,
	name: 'from-browser',
	email: 'from-browser',
	passwordHash: '',
});

export async function loadRow(): Promise<Row> {
	return import.meta.env.SSR ? serverRow(1, 'Ada') : browserRow(1);
}

export async function loadRows(): Promise<Row[]> {
	return import.meta.env.SSR ? [serverRow(1, 'Ada'), serverRow(2, 'Bo')] : [browserRow(1)];
}

export async function loadFailing(): Promise<string> {
	if (import.meta.env.SSR) throw new Error(`query failed: ${marker('ERROR_MESSAGE')}`);
	return 'from-browser';
}

export function describe(row: Row): string {
	return `${row.name} <${row.email}>`;
}
