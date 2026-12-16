// The crutch this tool replaces: with a wildcard shim in the program, raw `tsc` resolves
// every .tsrx import and reports nothing at all. TypeScript 7.1 reads the file instead, through the content mapper.
declare module '*.tsrx' {
	const component: (props: Record<string, unknown>) => unknown;
	export default component;
}
