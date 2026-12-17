declare module '*.sql' {
	const run: (params?: Record<string, unknown>) => unknown;
	export default run;
}
