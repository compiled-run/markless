import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RolldownMagicString } from 'rolldown';
import type { Plugin, ResolvedConfig } from 'vite';
import { MARKLESS_BUILD_TIME_SETUP_REPORT } from '../build/chunking.ts';
import type { LinkResolveContext } from '../link-driver.ts';
import { setupCalls, type SetupCall } from './candidates.ts';
import { decideSetupCallSafely, type SetupDecision } from './decide.ts';

const APP_SCRIPT = /\.[cm]?[jt]sx?$/;
const RUNTIME_SPECIFIER = '\0markless:stored-setup';
const RUNTIME_FILE = fileURLToPath(
	new URL(
		import.meta.url.endsWith('.ts') ? './stored-setup-runtime.ts' : './stored-setup-runtime.js',
		import.meta.url,
	),
);
const RUNTIME_IMPORT = `import { storedSetupFile as __marklessStoredSetupFile, inlineSetup as __marklessInlineSetup } from '${RUNTIME_SPECIFIER}';\n`;

/**
 * Runs, at build time, calls whose inputs the build knows and whose reach reads nothing of the page, and swaps each
 * chosen call for its stored result. A module with no chosen call is left exactly as it was.
 */
export function buildTimeSetup(): Plugin {
	let config: ResolvedConfig;
	const decisions: ReportedDecision[] = [];
	return {
		name: 'markless:build-time-setup',
		apply: 'build',
		enforce: 'pre',
		applyToEnvironment: (environment) => environment.config.consumer === 'client',
		configResolved(resolved) {
			config = resolved;
		},
		resolveId(source) {
			return source === RUNTIME_SPECIFIER ? RUNTIME_FILE : null;
		},
		transform: {
			filter: { id: { include: APP_SCRIPT, exclude: [/node_modules/, /\?/, /^\0/] } },
			async handler(code, id) {
				if (!id.startsWith(`${config.root}/`)) return null;
				const { calls } = setupCalls(code, id);
				if (calls.length === 0) return null;
				const options = {
					publicDir: config.publicDir,
					workDir: join(config.cacheDir, 'markless-build-time-setup'),
					display: (path: string) => relative(config.root, path),
				};
				const chosen: [SetupCall, SetupDecision][] = [];
				for (const call of calls) {
					const decision = await decideSetupCallSafely(
						this as unknown as LinkResolveContext,
						id,
						call,
						options,
					);

					decisions.push(reportedDecision(decision));
					if (decision.chosen && decision.stored) chosen.push([call, decision]);
				}
				if (chosen.length === 0) return null;
				const output = new RolldownMagicString(code);
				const preludes: string[] = [];
				chosen.forEach(([call, decision], index) => {
					const { expression, prelude } = replacement(
						this as unknown as EmitContext,
						config,
						decision,
						index,
					);
					output.overwrite(call.start, call.end, expression);
					if (prelude) preludes.push(prelude);
				});
				output.prepend(RUNTIME_IMPORT + preludes.join(''));
				return {
					code: output.toString(),
					map: output.generateMap({ hires: true }).toString(),
				};
			},
		},
		generateBundle() {
			if (decisions.length === 0) return;
			const stored = decisions.filter((decision) => decision.chosen);
			if (stored.length > 0)
				config.logger.info(
					`Markless computed ${stored.length} result${stored.length === 1 ? '' : 's'} at build time: ${stored.map((decision) => decision.call).join('; ')}. Report: ${MARKLESS_BUILD_TIME_SETUP_REPORT}`,
				);
			this.emitFile({
				type: 'asset',
				fileName: MARKLESS_BUILD_TIME_SETUP_REPORT,
				source: JSON.stringify({ version: 1, calls: decisions }, null, '\t'),
			});
		},
	};
}

// What the report keeps: no result bytes, and no measured times, which vary between builds.
function reportedDecision({ stored: _stored, cost: _cost, ...reported }: SetupDecision): ReportedDecision {
	return reported;
}

type ReportedDecision = Omit<SetupDecision, 'stored' | 'cost'>;

type EmitContext = {
	emitFile(file: { type: 'asset'; fileName: string; source: Uint8Array }): string;
};

type Replacement = { readonly expression: string; readonly prelude?: string };

// A file result starts fetching when its module runs; the call reads it when it would have run.
function replacement(
	context: EmitContext,
	config: ResolvedConfig,
	decision: SetupDecision,
	index: number,
): Replacement {
	const stored = decision.stored!;
	if (decision.chosen === 'inline')
		return {
			expression: `__marklessInlineSetup(${JSON.stringify(Buffer.from(stored).toString('base64'))})`,
		};
	const digest = createHash('sha256').update(stored).digest();
	const fileName = `assets/setup-${digest.toString('hex').slice(0, 16)}.bin`;
	context.emitFile({ type: 'asset', fileName, source: stored });
	const integrity = `sha256-${digest.toString('base64')}`;
	const reader = `__marklessSetup${index}`;
	return {
		expression: `${reader}()`,
		prelude: `const ${reader} = __marklessStoredSetupFile(${JSON.stringify(`${config.base}${fileName}`)}, ${JSON.stringify(integrity)});\n`,
	};
}
