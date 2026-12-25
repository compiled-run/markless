// Stands in for the package so the program pulls in no workspace sources.
declare module '@markless/core' {
	export type PropsOf<Tag extends Markless.IntrinsicTagName> =
		Markless.PropsOf<Tag> & { readonly children?: unknown };
}
