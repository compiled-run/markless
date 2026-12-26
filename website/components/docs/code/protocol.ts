/** One file of a `<Code>` block, as the reader edits it. */
export type CodeFile = { readonly name: string; readonly code: string };

/** Where a static `import`/`export from` names its module, or a whole `import()` call sits. */
export type ImportSite = {
	readonly start: number;
	readonly end: number;
	/** The module name; for a `computed` `import()`, the expression that yields it at run time. */
	readonly specifier: string;
	readonly dynamic: boolean;
	readonly computed?: boolean;
};

export type CompiledModule = {
	readonly id: string;
	readonly kind: 'script' | 'style';
	readonly code: string;
	readonly imports: readonly ImportSite[];
	/** The compiler wrote it, as a component's handler or update code; the frame runs it before the component mounts, as a build ships it with the component. */
	readonly generated?: true;
	/** Set on the compiler's payload module of one of the block's own files; its `state` export names that file's storage() cells. */
	readonly payload?: true;
};

/** A storage() key one of a block's own files declares, and the value it starts at. */
export type StoredValue = { readonly key: string; readonly fallback: string };

/** A problem in the reader's code; `line` and `column` are 1-based, and 0 when it has no place in a file. */
export type CodeDiagnostic = {
	readonly file: string;
	readonly line: number;
	readonly column: number;
	/** The error code and its one-line message. */
	readonly message: string;
	/** A warning: the page still builds. Absent for an error. */
	readonly severity?: 'warning';
	/** Why it is an error and what to do, when the compiler says. */
	readonly detail?: string;
	/** The span it names as offsets in the file: the parser's own, or the analyzer node the compiler's span starts at. */
	readonly start?: number;
	readonly end?: number;
};

/** One graph node or planned symbol a compile made, at the span of the entry file the compile records for it. */
export type CodePiece = {
	/** The id the compiler gives it, as `state:count` or `symbol:0`. */
	readonly id: string;
	/** The compiler's own kind for it, as `state` or `event-handler`. */
	readonly kind: string;
	/** A graph node, rather than a symbol: a value the page keeps, not code it runs. */
	readonly node: boolean;
	readonly start?: number;
	readonly end?: number;
	/** The module the build put the symbol in. */
	readonly module?: string;
	/** What the compile says it is for: an event name, the tag an update writes, `if` or `switch`. */
	readonly detail?: string;
};

/** The pieces of a block's entry file, from the compile that built it. */
export type CodePieces = { readonly file: string; readonly pieces: readonly CodePiece[] };

/** One saved value of the entry component, as its markless/state script would carry it now. */
export type PayloadCell = {
	readonly graphNodeId: string;
	readonly name: string;
	/** The serializer's encoding of the value, as JSON text. */
	readonly value?: string;
	/** Why the serializer would not encode it. */
	readonly refused?: string;
	/** The tags of the elements the view says show it. */
	readonly shownBy: readonly string[];
};

export type CompileOutcome =
	| {
			readonly ok: true;
			readonly entry: string;
			/** The folder the block's own files compiled in, ending in `/`. */
			readonly codeDir: string;
			readonly modules: readonly CompiledModule[];
			/** The rules of the block's CSS that draw an ink drawing, in the palette `<html data-ink>` names. */
			readonly inkStyle?: string;
			/** Present when the block asked for its pieces. */
			readonly pieces?: CodePieces;
			/** Present when the block asked for its warnings. */
			readonly warnings?: readonly CodeDiagnostic[];
	  }
	| { readonly ok: false; readonly diagnostics: readonly CodeDiagnostic[] };

/** Docs page to frame. */
export type FrameRequest =
	| {
			readonly type: 'code:modules';
			readonly id: number;
			readonly entry: string;
			readonly modules: readonly CompiledModule[];
			/** The block's `.css` files no module imports, applied as the result page's own stylesheets. */
			readonly pageStyles: readonly string[];
			readonly inkStyle?: string;
			/** Puts the run's own storage() keys back to their starting values before it renders: the first run after a reset. */
			readonly restoreStorage: boolean;
			/** Set for a block with pages/ or api/ files: the address it opens at, and where its files compiled. */
			readonly route?: { readonly address: string; readonly codeDir: string };
			/** Reports the entry component's saved values after the run renders, and again whenever they change. */
			readonly payload?: true;
	  }
	| {
			readonly type: 'code:look';
			readonly dark: boolean;
			readonly stylesheets: readonly string[];
			/** The page's viewport-relative custom properties, resolved to pixels on the page, and its colours as shown. */
			readonly tokens: Readonly<Record<string, string>>;
			/** While the starter shows: its exact width, and how far it sits from the whole device pixel the frame's document is drawn from. */
			readonly place?: { readonly left: number; readonly top: number; readonly width: number };
	  };

/** Frame to docs page. */
export type FrameReply =
	| { readonly type: 'code:ready' }
	| { readonly type: 'code:height'; readonly height: number }
	/** Document and window event records (`document.keydown`) the result's compiled code asked the relay for, first time each. */
	| { readonly type: 'code:events'; readonly names: readonly string[] }
	/** The saved values of the run `id`, as its payload would ship them now. */
	| { readonly type: 'code:payload'; readonly id: number; readonly cells: readonly PayloadCell[] }
	| {
			readonly type: 'code:result';
			readonly id: number;
			readonly ok: boolean;
			readonly diagnostics: readonly CodeDiagnostic[];
			/** The storage() keys the run's own files declare. */
			readonly storage?: readonly StoredValue[];
			/** The frame document's height once the result's fonts and images are ready to draw. */
			readonly height?: number;
	  };

/** Docs page to compile worker and back; `block` names the block the files belong to. */
export type WorkerRequest = {
	readonly id: number;
	readonly block: string;
	readonly files: readonly CodeFile[];
	/** The starter, compiled while nothing else waits; a real request for the block drops it. */
	readonly warmUp?: boolean;
	/** Answers with the pieces the entry file compiled to. */
	readonly pieces?: true;
	/** Answers with the warnings the build raised in the block's own files. */
	readonly warnings?: true;
	/** A block with pages/ files: its links to its own pages are checked and lowered against them first. */
	readonly routed?: true;
	readonly type?: undefined;
};
/** Asks what may be typed at `caret` of a block file, just after the reader typed the character before it. */
export type CompletionRequest = {
	readonly type: 'complete';
	readonly id: number;
	readonly block: string;
	readonly file: string;
	readonly source: string;
	readonly caret: number;
};
/** Asks what the token at `offset` of a block file is. */
export type InfoRequest = {
	readonly type: 'info';
	readonly id: number;
	readonly block: string;
	readonly file: string;
	readonly source: string;
	readonly offset: number;
};
/** A token's card: the construct or documented name with its sentence, or a name with what the analyzer says it is. */
export type InfoAnswer = {
	readonly start: number;
	readonly end: number;
	readonly token: string;
	readonly kind: string;
	readonly doc: string;
	/** Where a name is declared: the block file and its 1-based line. */
	readonly declared?: { readonly file: string; readonly line: number };
	/** The module an imported name comes from, as the import writes it. */
	readonly from?: string;
	readonly fromLastGood: boolean;
};
/** Asks where the name at `offset` is declared, or for its rename to `name`, with every block file as the editors hold it. */
type SymbolAsk = {
	readonly id: number;
	readonly block: string;
	readonly file: string;
	readonly offset: number;
	readonly files: readonly CodeFile[];
};
export type SymbolRequest =
	| (SymbolAsk & { readonly type: 'definition' })
	| (SymbolAsk & { readonly type: 'renameable' })
	| (SymbolAsk & { readonly type: 'rename'; readonly name: string });
/** A span of a block file. */
export type Place = { readonly file: string; readonly start: number; readonly end: number };
/** The name a rename at the caret would start from, or why nothing there can be renamed. */
export type RenameSite = (Place & { readonly name: string }) | { readonly refused: string };
/** A rename as one replacement per file, so each file takes it as one undo step, or why it was refused. */
export type RenameAnswer =
	| { readonly edits: readonly (Place & { readonly value: string })[]; readonly caret?: number }
	| { readonly refused: string };
export type CompletionWant = 'reason' | 'blocks' | 'tags' | 'attributes' | 'classes' | 'specifiers' | 'exports' | 'names';
export type CompletionRow = {
	readonly label: string;
	/** A short label for what the row is. */
	readonly kind: string;
	readonly doc: string;
	/** What accepting writes in place of the typed word; `|` marks the caret. The label when absent. */
	readonly insert?: string;
	/** A tag that never has content (`void`), or a component written self-closing (`self`). */
	readonly closes?: 'void' | 'self';
};
export type CompletionAnswer = {
	readonly want: CompletionWant;
	/** Where the word the rows complete begins; the reader's typing from here filters them. */
	readonly anchor: number;
	readonly rows: readonly CompletionRow[];
	/** The code did not parse, so the rows come from the last version of it that did. */
	readonly fromLastGood: boolean;
	/** Why the rows will not build where they would go. */
	readonly note?: string;
};
/** What the editor writes after a typed key so a tag stays parseable: `start..end`, at or after the caret, becomes `value`; the caret stays. */
export type TypingEdit = { readonly want: 'edit'; readonly start: number; readonly end: number; readonly value: string };
export type WorkerReply =
	| { readonly id: number; readonly outcome: CompileOutcome }
	| { readonly id: number; readonly completions: CompletionAnswer | TypingEdit | null }
	| { readonly id: number; readonly info: InfoAnswer | null }
	| { readonly id: number; readonly place: Place | null }
	| { readonly id: number; readonly renamed: RenameAnswer }
	| { readonly id: number; readonly site: RenameSite };
