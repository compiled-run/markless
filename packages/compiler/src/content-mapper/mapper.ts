import { compileToVolarMappings } from '../editor.ts';
import type { MarklessTsrxTypeServiceResult, RepairedError } from '../type-service.ts';
import { ignoreDirectives } from './diagnostic-directives.ts';
import { exportStub } from './export-stub.ts';
import type {
	InitializeResult,
	MapperDiagnostic,
	OpenProjectResult,
	TransformResult,
} from './protocol.ts';
import { toSpanMappings } from './span-mappings.ts';

// TypeScript prints a code as `TSRX771000`; `77` marks the ones a connector reports.
const DIAGNOSTIC_SOURCE = 'TSRX';
const COMPILE_ERROR = 771000;
const USAGE_ERROR = 771001;
const INVALID_OPTIONS = 771003;

/** Turns page files into the TypeScript that TypeScript 7.1 checks in their place. */
export class ContentMapper {
	readonly #lastGood = new Map<string, string>();

	initialize(positionEncodings: readonly unknown[]): InitializeResult {
		if (!positionEncodings.includes('utf-16'))
			throw new Error('@markless/compiler needs a TypeScript that takes UTF-16 positions');
		return { positionEncoding: 'utf-16', diagnosticSource: DIAGNOSTIC_SOURCE };
	}

	openProject(options: unknown): OpenProjectResult {
		const names = options && typeof options === 'object' ? Object.keys(options) : [];
		if (names.length === 0) return { configIdentity: '' };
		return {
			configIdentity: '',
			optionDiagnostics: names.map((name) => ({
				path: [name],
				messageText: `@markless/compiler takes no content mapper option "${name}".`,
				code: INVALID_OPTIONS,
			})),
		};
	}

	transform(fileName: string, source: string): TransformResult {
		let compiled: MarklessTsrxTypeServiceResult;
		try {
			compiled = compileToVolarMappings(source, fileName, {
				loose: true,
				wrongClosingTags: true,
			});
		} catch (error) {
			return {
				text: exportStub(this.#lastGood.get(fileName)),
				extension: '.ts',
				mappings: [],
				diagnostics: [toDiagnostic(asCompileError(error), source, COMPILE_ERROR)],
			};
		}
		this.#lastGood.set(fileName, compiled.parsedSource);
		const { code, errors, mappings, repairedError, sourceAst } = compiled;
		const directives = ignoreDirectives(errors, sourceAst, mappings);
		return {
			text: code,
			extension: '.tsx',
			mappings: toSpanMappings(mappings, code, source),
			diagnostics: [
				...(repairedError ? [toDiagnostic(repairedError, source, COMPILE_ERROR)] : []),
				...errors.map((error) => toDiagnostic(error, source, USAGE_ERROR)),
			],
			...(directives.length > 0 && {
				diagnosticDirectives: { unusedExpectDirectiveDiagnostics: [], directives },
			}),
		};
	}
}

function asCompileError(error: unknown): RepairedError {
	if (!(error instanceof Error)) return { message: String(error) };
	const pos = 'pos' in error && typeof error.pos === 'number' ? error.pos : undefined;
	const end = 'end' in error && typeof error.end === 'number' ? error.end : undefined;
	return { message: error.message, pos, end };
}

function toDiagnostic(error: RepairedError, source: string, code: number): MapperDiagnostic {
	const start = Math.min(error.pos ?? 0, source.length);
	const end = Math.min(Math.max(error.end ?? 0, start + 1), source.length);
	return { start, length: end - start, code, messageText: error.message };
}
