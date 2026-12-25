export type OrdinaryPage = {
	readonly id: string;
	/** The test's name. */
	readonly says: string;
	readonly page: string;
	/** The page's own modules, imported as `./name`. */
	readonly files?: Readonly<Record<string, string>>;
	/** A browser expression for what the page shows where the text of `<main>` does not tell. */
	readonly reads?: string;
	/** The text of `<main>`, spaces aside, at load. */
	readonly shows: string;
	/** Each press names a `data-t`, with the text of `<main>` once it is handled, and which one to press where several share the name. */
	readonly presses: ReadonlyArray<readonly [press: string, shows: string, at?: number]>;
};
