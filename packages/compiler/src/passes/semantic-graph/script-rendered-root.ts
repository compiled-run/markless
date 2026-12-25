/**
 * The component a module roots at: `ruleRoot`, unless script code renders other exports of the module and not
 * `ruleRoot`; then the first of `candidates` exported under a name script code renders.
 */
export function rootRenderedByScript<T>(
	ruleRoot: T | undefined,
	candidates: ReadonlyArray<T>,
	exportNameOf: (candidate: T) => string | undefined,
	scriptRenderedExports: readonly string[] | undefined,
): T | undefined {
	if (!scriptRenderedExports?.length) return ruleRoot;
	const rendered = new Set(scriptRenderedExports);
	const isRendered = (candidate: T) => {
		const exportName = exportNameOf(candidate);
		return exportName !== undefined && rendered.has(exportName);
	};
	if (ruleRoot !== undefined && isRendered(ruleRoot)) return ruleRoot;
	return candidates.find(isRendered) ?? ruleRoot;
}
