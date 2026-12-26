import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAllDocuments } from 'yaml';
import { beforeAll, describe, expect, it } from 'vitest';
import { APPS, appsDir } from '../../apps/measure.ts';
import { renderFlow } from '../../proofs/ladder.ts';
import { readProofExpected } from '../../src/harness/checks/expected.ts';
import { compileRungApp, readAppConfig } from '../../src/harness/rung.ts';

const documents = (yaml: string) => parseAllDocuments(yaml).map((document) => document.toJS());

const compile = (app: string, options: { partial?: true; target?: 'ios' }) => {
	const dir = join(appsDir, app);
	return compileRungApp(dir, { ...options, ...readAppConfig(dir) });
};
type Compiled = ReturnType<typeof compile>;

// Compiled before the tests' clocks start: a busy machine needs longer for an app than for a test.
// An app that does not compile is reported by the tests that read it.
const drawn = new Map<string, Compiled>();
let checkinOnIos: Compiled;
beforeAll(async () => {
	for (const app of APPS) {
		drawn.set(app, compile(app, { partial: true }));
		await drawn.get(app)!.catch(() => {});
	}
	checkinOnIos = compile('checkin', { target: 'ios' });
	await checkinOnIos.catch(() => {});
}, 240_000);

describe('the yardstick apps as phone rungs', () => {
	it.each(APPS)('%s: flow.yaml is the flow its expected.json describes', (app) => {
		const dir = join(appsDir, app);
		const expected = readProofExpected(
			JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')),
			join(dir, 'expected.json'),
		);
		expect(documents(readFileSync(join(dir, 'flow.yaml'), 'utf8'))).toEqual(
			documents(renderFlow(app, expected, readAppConfig(dir))),
		);
	});

	it.each(APPS)('%s draws its own header, so the phones show no system navigation bar', async (app) => {
		const build = await drawn.get(app)!;
		expect(build.payload).toMatchObject({ navigationBar: false });
	});

	it("reads an app's own app.json, in its folder", () => {
		expect(readAppConfig(join(appsDir, 'checkin')).device?.usage).toMatchObject({
			camera: expect.any(String),
			location: expect.any(String),
		});
	});

	it('lowers @markless/ui families an app page imports, as the app build resolves them', async () => {
		const build = await checkinOnIos;
		const settings = build.diagnostics.filter(
			(diagnostic) =>
				diagnostic.page === 'pages/settings.tsui' && diagnostic.severity === 'error',
		);
		expect(settings.map((diagnostic) => diagnostic.message)).toEqual([]);
	});
});
