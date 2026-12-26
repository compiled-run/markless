import { listRows } from './rows.ts';

const apiKey = process.env.VENDOR_API_KEY ?? 'missing';

export async function savedNote(name: string): Promise<string> {
	return `${name}: ${(await listRows()).length} saved (${apiKey.length})`;
}

export async function stageTotal(stage: string): Promise<string> {
	return `${stage}: ${(await listRows()).length} saved (${apiKey.length})`;
}

export async function newestNote(): Promise<{ id: string }> {
	return { id: `newest${(await listRows()).length}` };
}

export async function listNotes(): Promise<{ id: string; title: string }[]> {
	return [...(await listRows()), 'first'].map((_, at, all) => ({ id: `n${all.length - at}`, title: `t${all.length - at}` }));
}
