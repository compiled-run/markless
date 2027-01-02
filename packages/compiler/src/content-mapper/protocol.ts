// The JSON TypeScript 7.1 exchanges with a content mapper: `internal/contentmapper` and `internal/spanmap` in microsoft/TypeScript.

export const SpanKind = {
	/** Identical text on both sides, the only kind TypeScript edits through. */
	Verbatim: 0,
	/** The same thing spelled differently. */
	Atom: 1,
	/** A name spelled differently; an error covering it shows the authored name. */
	Alias: 2,
} as const;
export type SpanKind = (typeof SpanKind)[keyof typeof SpanKind];

/** What the editor may do through a span. Errors always go through. */
export const SpanFeature = {
	Hover: 1 << 0,
	SignatureHelp: 1 << 1,
	Completion: 1 << 2,
	Definition: 1 << 3,
	TypeDefinition: 1 << 4,
	Implementation: 1 << 5,
	References: 1 << 6,
	DocumentHighlights: 1 << 7,
	Rename: 1 << 8,
	CallHierarchy: 1 << 9,
	CodeActions: 1 << 10,
	Formatting: 1 << 11,
	InlayHints: 1 << 12,
	SemanticTokens: 1 << 13,
	FoldingRanges: 1 << 14,
	SelectionRanges: 1 << 15,
	LinkedEditing: 1 << 16,
	AutoInsert: 1 << 17,
	DocumentSymbols: 1 << 18,
	CodeLens: 1 << 19,
} as const;

/** Hides TypeScript's own errors in a generated range. */
export const IGNORE_ERRORS = 0;

export type SpanMapping = readonly [
	generatedStart: number,
	generatedLength: number,
	originalStart: number,
	originalLength: number,
	kind: SpanKind,
	features: number,
];

export type DiagnosticDirective = readonly [
	originalStart: number,
	originalLength: number,
	generatedStart: number,
	generatedEnd: number,
	policy: typeof IGNORE_ERRORS,
];

export type MapperDiagnostic = {
	readonly start: number;
	readonly length: number;
	readonly code: number;
	readonly messageText: string;
};

export type InitializeResult = {
	readonly positionEncoding: 'utf-16';
	readonly diagnosticSource: string;
};

export type OpenProjectResult = {
	/** What a file's result depends on besides its own text. */
	readonly configIdentity: string;
	/** A change to one of these opens the project again. */
	readonly watchedFiles: readonly string[];
	readonly optionDiagnostics?: ReadonlyArray<{
		readonly path: readonly string[];
		readonly messageText: string;
		readonly code: number;
	}>;
};

export type TransformResult = {
	readonly text: string;
	readonly extension: '.ts' | '.tsx';
	readonly mappings: readonly SpanMapping[];
	readonly diagnostics?: readonly MapperDiagnostic[];
	readonly diagnosticDirectives?: {
		readonly unusedExpectDirectiveDiagnostics: readonly [];
		readonly directives: readonly DiagnosticDirective[];
	};
};
