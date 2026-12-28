// What the blackboard shows for the lines typed in the notebook: a line starting with # is a heading, **words** are bold, a line that is <Volcano /> is the live volcano, anything else is a paragraph.
export const START = '# Volcanoes\nThey are **very hot**.\n<Volcano />';

export const SLOTS = [0, 1, 2, 3, 4];

export type Line = { readonly kind: 'heading' | 'text' | 'volcano' | 'none'; readonly before: string; readonly bold: string; readonly after: string };

const NONE: Line = { kind: 'none', before: '', bold: '', after: '' };

function lineOf(raw: string): Line {
	const text = raw.trim();
	if (!text) return NONE;
	if (text === '<Volcano />' || text === '<Volcano/>') return { kind: 'volcano', before: '', bold: '', after: '' };
	const heading = text.startsWith('# ');
	const body = heading ? text.slice(2) : text;
	const open = body.indexOf('**');
	const close = open >= 0 ? body.indexOf('**', open + 2) : -1;
	const kind = heading ? 'heading' : 'text';
	if (close < 0) return { kind, before: body, bold: '', after: '' };
	return { kind, before: body.slice(0, open), bold: body.slice(open + 2, close), after: body.slice(close + 2) };
}

/** The board's lines, one per slot, from what is typed. */
export const linesOf = (typed: string) => SLOTS.map((slot) => lineOf(typed.split('\n')[slot] ?? ''));

export const lineAt = (typed: string, slot: number) => linesOf(typed)[slot] ?? NONE;

export const hasVolcano = (typed: string) => linesOf(typed).some((line) => line.kind === 'volcano');
