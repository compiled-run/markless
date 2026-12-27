import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { messages, STRICT_OPTIONS, typeDiagnostics } from '../../../../scripts/test-utils/typescript.ts';
import { CHECK, drawing, ERRORS, VARIANTS, wrap } from './editor.ts';
import { compactArt } from '../ink/compact-path.ts';

const art = drawing();
const page = readFileSync(new URL('../../../pages/tooling/type-checking.mdx', import.meta.url), 'utf8');
const text = (runs: { t: string }[]) => runs.map((r) => r.t).join('');

/** What TypeScript itself says about one line of code. */
const printed = (code: string) => {
	const file = '/figure.ts';
	const found = typeDiagnostics([file], STRICT_OPTIONS, new Map([[file, `${code}\nexport {};`]]));
	return found.map((error, i) => ({ code: error.code, message: messages(found)[i] }));
};

// Starting TypeScript belongs to no test, so each test keeps its own limit.
let size: ReturnType<typeof printed>;
let titel: ReturnType<typeof printed>;
beforeAll(() => {
	size = printed('declare const size: string; export const width: number = size;');
	titel = printed("const title = 'Hello'; void title; void titel;");
}, 60_000);

describe('type checking figure', () => {
	it('draws the same scene twice', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is frozen (refresh with -u after a geometry change)', async () => {
		const module = `// Written by type-checking.test.ts from editor.ts. Refresh with the figure tests and -u.
import type { drawing } from './editor.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(compactArt(art), null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./editor.art.ts');
	});

	// The values came from running the type check on this card.tsui and avatar.tsui.
	it('shows the messages TypeScript prints for these two mistakes', () => {
		expect(ERRORS.size).toMatchObject(size[0]!);
		expect(ERRORS.titel).toMatchObject(titel[0]!);
		expect(text(VARIANTS.size.wrong)).toContain('<Avatar size="large" />');
		expect(text(VARIANTS.titel.wrong)).toContain('{titel}');
	});

	// From the repo checker on the same card.tsui text: TypeScript counts a tab as one column.
	it('prints the error lines npm run check prints, at their real line and column', () => {
		expect(CHECK.errors.map((e) => e.text)).toEqual([
			"pages/card.tsui(8,11): error TS2322: Type 'string' is not assignable to type 'number'.",
			"pages/card.tsui(9,8): error TS2552: Cannot find name 'titel'. Did you mean 'title'?",
		]);
		expect(CHECK.pass).toHaveLength(2);
		for (const line of [...CHECK.pass, ...CHECK.errors.map((e) => e.text)]) expect(wrap(line).join(' ')).toBe(line);
		expect(art.terminal.shift).toBeGreaterThan(0);
	});

	it('quotes the same messages on the page, with no internals', () => {
		expect(page).toContain(ERRORS.size.message);
		expect(page).toContain(ERRORS.titel.message);
		expect(page).not.toMatch(/TSX copy|type service|emit/i);
	});
});
