import { basename, dirname, normalize } from 'pathe';
import { compileToVolarMappings } from '../editor.ts';
import type { MarklessTsrxTypeServiceResult, RepairedError } from '../type-service.ts';
import { ignoreDirectives } from './diagnostic-directives.ts';
import { exportStub } from './export-stub.ts';
import { exposure, filesCalls, hiddenTypeMessage } from './files-calls.ts';
import { isMarkdown, ProjectReader, type OpenedProject, type ProjectFiles } from './project.ts';
import {
	IGNORE_ERRORS,
	type InitializeResult,
	type MapperDiagnostic,
	type OpenProjectResult,
	type TransformResult,
} from './protocol.ts';
import { toSpanMappings } from './span-mappings.ts';

// TypeScript prints a code as `TSUI771000`; `77` marks the ones a connector reports.
const DIAGNOSTIC_SOURCE = 'TSUI';
const COMPILE_ERROR = 771000;
const USAGE_ERROR = 771001;
const INVALID_OPTIONS = 771003;
const UNREADABLE_DETAILS = 771004;
const HIDDEN_TYPE = 771005;
const OWN_FILE_NAME = 771006;

/** Turns page files into the TypeScript that TypeScript 7.1 checks in their place. */
export class ContentMapper {
	readonly #lastGood = new Map<string, string>();
	readonly #answers = new Map<string, { source: string; context: string; json: string }>();
	readonly #reader: ProjectReader;
	readonly #projects = new Map<string, OpenedProject>();
	/** Loaded with the first Markdown file, so a project that lists none never loads the YAML reader. */
	#markdown: typeof import('./markdown.ts') | undefined;

	constructor(files: ProjectFiles) {
		this.#reader = new ProjectReader(files);
	}

	initialize(positionEncodings: readonly unknown[]): InitializeResult {
		if (!positionEncodings.includes('utf-16'))
			throw new Error('@markless/compiler needs a TypeScript that takes UTF-16 positions');
		return { positionEncoding: 'utf-16', diagnosticSource: DIAGNOSTIC_SOURCE };
	}

	openProject({
		handle,
		configFile,
		compilerOptions,
		options,
	}: {
		readonly handle: string;
		readonly configFile: string;
		readonly compilerOptions: unknown;
		readonly options: unknown;
	}): OpenProjectResult {
		const project = this.#reader.open(configFile && normalize(configFile), compilerOptions);
		this.#projects.set(handle, project);
		const names = options && typeof options === 'object' ? Object.keys(options) : [];
		return {
			configIdentity: project.identity,
			watchedFiles: project.watched,
			...(names.length > 0 && {
				optionDiagnostics: names.map((name) => ({
					path: [name],
					messageText: `@markless/compiler takes no content mapper option "${name}".`,
					code: INVALID_OPTIONS,
				})),
			}),
		};
	}

	closeProject(handle: string): void {
		this.#projects.delete(handle);
	}

	/** The JSON of `transform`, kept because TypeScript asks for every file again after any call changes. */
	async answer(fileName: string, source: string, handle: string): Promise<string> {
		const file = normalize(fileName);
		const context = contextOf(file, this.#projects.get(handle));
		const known = this.#answers.get(file);
		if (known?.source === source && known.context === context) return known.json;
		// Text, for as many objects would make the first check of a project slower.
		const json = JSON.stringify(await this.transform(fileName, source, handle));
		this.#answers.set(file, { source, context, json });
		return json;
	}

	async transform(fileName: string, source: string, handle: string): Promise<TransformResult> {
		const project = this.#projects.get(handle);
		const file = normalize(fileName);
		if (isMarkdown(file)) {
			this.#markdown ??= await import('./markdown.ts');
			return transformMarkdown(this.#markdown, file, source, project);
		}
		const result = this.#transformPage(fileName, source);
		return project?.callers.has(file) ? withCalls(result, fileName, source) : result;
	}

	#transformPage(fileName: string, source: string): TransformResult {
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

/** What the answer for a file depends on besides its own text. */
function contextOf(file: string, project: OpenedProject | undefined): string {
	if (!isMarkdown(file)) return project?.callers.has(file) ? 'calls' : '';
	const identity = project?.calls.get(dirname(file))?.identity ?? '';
	const names = project?.named.get(file)?.join('\n') ?? '';
	return `${project?.first.has(file)}\n${identity}\n${names}`;
}

function transformMarkdown(
	{ mapMarkdown }: typeof import('./markdown.ts'),
	file: string,
	source: string,
	project: OpenedProject | undefined,
): TransformResult {
	const calls = project?.calls.get(dirname(file))?.calls ?? [];
	// One file of the folder says that its type is out of reach, not each of them.
	const shown = project?.first.has(file) ? calls : calls.filter((call) => call.type);
	return mapMarkdown(file, source, shown, project?.named.get(file) ?? [], {
		unreadable: UNREADABLE_DETAILS,
		hiddenType: HIDDEN_TYPE,
		ownFileName: OWN_FILE_NAME,
	});
}

/** A page that calls `files<Show>()` also hands `Show` to the files in the folder, or says why it cannot. */
function withCalls(result: TransformResult, fileName: string, source: string): TransformResult {
	const calls = filesCalls(source, fileName) ?? [];
	const names = [...new Set(calls.flatMap(({ exposed }) => exposed))];
	const diagnostics = calls.flatMap(({ hidden }) =>
		hidden
			? [
					{
						start: hidden.start,
						length: hidden.end - hidden.start,
						code: HIDDEN_TYPE,
						messageText: hiddenTypeMessage(hidden, basename(fileName)),
					},
				]
			: [],
	);
	// A page that does not compile has none of its types to hand over.
	const added = names.length > 0 && result.extension === '.tsx' ? exposure(names) : '';
	return {
		...result,
		text: result.text + added,
		diagnostics: [...(result.diagnostics ?? []), ...diagnostics],
		diagnosticDirectives: {
			unusedExpectDirectiveDiagnostics: [],
			directives: [
				...(result.diagnosticDirectives?.directives ?? []),
				[0, 0, result.text.length, result.text.length + added.length, IGNORE_ERRORS],
			],
		},
	};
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
