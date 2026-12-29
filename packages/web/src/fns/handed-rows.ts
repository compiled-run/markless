import type { ResumeDomElement } from '../resume-types.ts';

export type HandedRow = {
	readonly itemName: string;
	readonly instance: string;
	readonly props: ReadonlyArray<string>;
	readonly copies: ReadonlyArray<{ readonly instance: string; readonly field: ReadonlyArray<string> }>;
	/** What the field held when the callback ran. */
	readonly typed?: { readonly value?: unknown; readonly checked?: unknown };
};

/** The fields whose component may keep a change its row's callback refused, until the row's list has been drawn again. */
export const handedRows = new Map<ResumeDomElement, HandedRow>();
