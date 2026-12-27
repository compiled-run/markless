import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { messages, STRICT_OPTIONS, typeDiagnostics } from '../../../../scripts/test-utils/typescript.ts';
import { drawing, EXTENSION, HEADING, HINTS, LINES, TYPO } from './editor.ts';
import { compactArt } from '../ink/compact-path.ts';

const art = drawing();
const recommended = JSON.parse(readFileSync(new URL('../../../../packages/cli/templates/common/.vscode/extensions.json', import.meta.url), 'utf8')) as { recommendations: string[] };
const text = (runs: { t: string }[]) => runs.map((r) => r.t).join('');
const texts = (part: { layers: { texts: { text: string }[] }[] }) => part.layers.flatMap((l) => l.texts.map((t) => t.text));

/** What TypeScript itself says about one line of code. */
const printed = (code: string) => {
	const file = '/figure.ts';
	const found = typeDiagnostics([file], STRICT_OPTIONS, new Map([[file, `${code}\nexport {};`]]));
	return found.map((error, i) => ({ code: error.code, message: messages(found)[i] }));
};

// Starting TypeScript belongs to no test, so each test keeps its own limit.
let typo: ReturnType<typeof printed>;
beforeAll(() => {
	typo = printed("let name = 'Ada'; void nmae;");
}, 60_000);

describe('editor setup figure', () => {
	it('draws the same scene twice', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is frozen (refresh with -u after a geometry change)', async () => {
		const module = `// Written by editor-setup.test.ts from editor.ts. Refresh with the figure tests and -u.
import type { drawing } from './editor.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(compactArt(art), null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./editor.art.ts');
	});

	it('lists the extension a new app recommends', () => {
		expect(recommended.recommendations).toContain(EXTENSION.id);
		expect(texts(art.base)).toContain('profile.tsui');
		expect(texts(art.listing)).toEqual(expect.arrayContaining(['TSUI', EXTENSION.publisher, EXTENSION.installs, 'TypeScript with user…']));
	});

	it('walks install, hover, then typo, with a ring for each', () => {
		expect(Object.keys(HINTS)).toEqual(['install', 'hover', 'typo']);
		for (const key of Object.keys(HINTS)) expect(art.rings[key as keyof typeof HINTS].layers.length).toBeGreaterThan(0);
	});

	// TYPO came from running the type check on this profile.tsui with {nmae}.
	it('shows the message TypeScript prints for the typo', () => {
		expect(typo).toEqual([TYPO]);
		expect(text(HEADING.typo)).toContain('{nmae}');
		expect(LINES.map(text).join('\n')).toContain("let name = state('Ada');");
		expect(LINES.map(text).join('\n')).not.toMatch(/count|cart|weather/i);
	});
});
