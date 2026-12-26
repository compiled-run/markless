declare module 'virtual:brand-font' {
	/** The brand face's files as built asset URLs, one entry per weight; empty when the build has no brand face. */
	const faces: readonly { readonly weight: string; readonly woff2: string; readonly woff: string }[];
	export default faces;
}
