import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { messages, STRICT_OPTIONS, typeDiagnostics } from '../../../../scripts/test-utils/typescript.ts';
import { drawing, EXTENSION, HEADING, HINTS, LINES, MATCHES, TYPO } from './editor.ts';

const art = drawing();
const recommended = JSON.parse(readFileSync(new URL('../../../../packages/cli/templates/common/.vscode/extensions.json', import.meta.url), 'utf8')) as { recommendations: string[] };
const listed = JSON.parse(readFileSync(new URL('../../../../packages/vscode/package.json', import.meta.url), 'utf8')) as { name: string; publisher: string; displayName: string; description: string };
const text = (runs: { t: string }[]) => runs.map((r) => r.t).join('');
const texts = (part: { layers: { texts: { text: string }[] }[] }) => part.layers.flatMap((l) => l.texts.map((t) => t.text));

/** What TypeScript itself says about one line of code. */
const printed = (code: string) => {
	const file = '/figure.ts';
	const found = typeDiagnostics([file], STRICT_OPTIONS, new Map([[file, `${code}\nexport {};`]]));
	return found.map((error, i) => ({ code: error.code, message: messages(found)[i] }));
};

describe('editor setup figure', () => {
	it('draws the same scene twice', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is frozen (refresh with -u after a geometry change)', async () => {
		const module = `// Written by editor-setup.test.ts from editor.ts. Refresh with the figure tests and -u.
import type { drawing } from './editor.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./editor.art.ts');
	});

	it('lists the extension a new app recommends', () => {
		expect(recommended.recommendations).toContain(EXTENSION.id);
		expect(EXTENSION).toMatchObject({ id: `${listed.publisher}.${listed.name}`, name: listed.displayName, description: listed.description });
		expect(texts(art.base)).toContain('profile.tsui');
		expect(texts(art.listing)).toEqual(expect.arrayContaining(['TSUI', EXTENSION.publisher, EXTENSION.installs, 'TypeScript with user…']));
		expect(texts(art.empty)).toEqual(['No extensions found.']);
	});

	it('matches searches the way the listing does: ts and tsui find it, other words do not', () => {
		for (const q of ['ts', 'tsui', 'TSUI', 'typescript']) expect(MATCHES.includes(q.toLowerCase())).toBe(true);
		for (const q of ['python', 'vue', 'zzz']) expect(MATCHES.includes(q)).toBe(false);
		expect(Object.keys(HINTS)).toEqual(['search', 'install', 'hover', 'typo']);
		expect(art.rings.search.layers.length).toBeGreaterThan(0);
	});

	// TYPO came from running the type check on this profile.tsui with {nmae}.
	it('shows the message TypeScript prints for the typo', () => {
		expect(printed("let name = 'Ada'; void nmae;")).toEqual([TYPO]);
		expect(text(HEADING.typo)).toContain('{nmae}');
		expect(LINES.map(text).join('\n')).toContain("let name = state('Ada');");
		expect(LINES.map(text).join('\n')).not.toMatch(/count|cart|weather/i);
	});
});
