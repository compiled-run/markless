// Stands in for the package so the program pulls in no workspace sources.
declare module '@markless/core' {
	export type PropsOf<Tag extends Markless.IntrinsicTagName> =
		Markless.IntrinsicElementFor<Tag> & { readonly children?: unknown };
}
