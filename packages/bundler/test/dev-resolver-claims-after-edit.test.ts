import { expect, test } from 'vitest';
import { MarklessCompileError, normalizeMarklessDevError } from '../src/dev-error/index.ts';
import { createMarklessDevGraph } from '../src/dev.ts';
import { createPluginState, registerTransformArtifacts } from '../src/plugin-state.ts';
import { transformTsrxModule } from '../src/transform.ts';
import type { MarklessVirtualModule } from '../src/types.ts';

const filename = '/workspace/app/pages/approvals.tsrx';
const page = `import { state } from '@markless/core';
export default function Approvals() @{
	let shown = state(0);
	<section>
		<button onClick={() => (shown = 1)}>Open</button>
		<button onClick={() => (shown = 2)}>Close</button>
		<output>{shown}</output>
	</section>
}`;

// A dev edit to a child the page composes re-links the page: its resolver's claims become a new set, not a superset.
const withResolverClaims = (
	modules: ReadonlyArray<MarklessVirtualModule>,
	claims: (current: ReadonlyArray<string>) => ReadonlyArray<string>,
) =>
	modules.map((module) =>
		module.type === 'resolver'
			? { ...module, symbolClaims: claims(module.symbolClaims ?? []) }
			: module,
	);

async function published() {
	const state = createPluginState();
	const result = await transformTsrxModule({ filename, source: page, environment: 'client' });
	const resolver = result.virtualModules.find((module) => module.type === 'resolver')!;
	expect(resolver.symbolClaims?.length).toBeGreaterThan(1);
	const input = {
		source: filename,
		manifestSource: filename,
		dev: createMarklessDevGraph(),
		environment: 'client' as const,
		finalPublication: true,
		recordSymbolClaims: false,
	};
	registerTransformArtifacts(state, {
		...input,
		owner: `${filename}?markless-resume`,
		devServer: true,
		result,
	});
	const edited = {
		...result,
		virtualModules: withResolverClaims(result.virtualModules, (claims) => [
			...claims.slice(1),
			'components/Quote.tsrx:symbol:0',
		]),
	};
	return { state, input, resolver, edited };
}

test("a dev server's re-transform after an edit publishes the resolver's new claim set", async () => {
	const { state, input, resolver, edited } = await published();

	registerTransformArtifacts(state, {
		...input,
		owner: `${filename}?markless-resume`,
		devServer: true,
		result: edited,
	});

	expect(state.virtualModules.get(resolver.id)?.symbolClaims).toContain(
		'components/Quote.tsrx:symbol:0',
	);
});

test('after an edit the server and client transforms keep the claim set a fresh server would', async () => {
	const state = createPluginState();
	const result = await transformTsrxModule({ filename, source: page, environment: 'client' });
	const resolver = result.virtualModules.find((module) => module.type === 'resolver')!;
	const claims = resolver.symbolClaims!;
	const publish = (owner: string, set: ReadonlyArray<string>) =>
		registerTransformArtifacts(state, {
			source: filename,
			manifestSource: filename,
			dev: createMarklessDevGraph(),
			environment: owner.startsWith('server') ? 'server' : 'client',
			finalPublication: true,
			recordSymbolClaims: false,
			devServer: true,
			owner,
			result: {
				...result,
				virtualModules: withResolverClaims(result.virtualModules, () => set),
			},
		});
	const server = `server\0${filename}`;
	const client = `client\0${filename}?markless-resume`;
	publish(server, claims);
	publish(client, claims.slice(1));
	const edited = [
		...claims.slice(1),
		'components/Quote.tsrx:symbol:0',
		'components/Quote.tsrx:symbol:1',
	];

	publish(server, edited);
	publish(client, edited.slice(1));

	expect(state.virtualModules.get(resolver.id)?.symbolClaims).toEqual(edited);
});

test('two sibling requests of one build that publish disjoint claim sets still contradict', async () => {
	const { state, input, edited } = await published();

	let thrown: unknown;
	try {
		registerTransformArtifacts(state, {
			...input,
			owner: `${filename}?markless-symbols`,
			result: edited,
		});
	} catch (error) {
		thrown = error;
	}

	expect(thrown).toBeInstanceOf(MarklessCompileError);
	expect((thrown as Error).message).toContain('MARKLESS_RESOLVER_CLAIMS_DIVERGED');
	// The overlay's card: a short title naming the file, why it stopped, and what to do.
	const [shown] = normalizeMarklessDevError(thrown).diagnostics;
	expect(shown).toMatchObject({ code: 'MARKLESS_RESOLVER_CLAIMS_DIVERGED' });
	expect(shown?.message).toContain(filename);
	expect(shown?.message).not.toContain('virtual:');
	expect(shown?.why).toBeTruthy();
	expect(shown?.suggestion).toContain('restart the dev server');
});
