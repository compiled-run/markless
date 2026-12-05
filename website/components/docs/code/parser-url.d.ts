declare module 'virtual:code-parser-url' {
	/** Where a playground worker build downloads the TSRX parser binary from; empty where the parser ships inside the worker. */
	const url: string;
	export default url;
}
