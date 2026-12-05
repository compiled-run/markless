/**
 * The body of a `<style>` or `<script>` element as written, which the parser keeps as text,
 * or null when the body is an expression instead.
 */
export function rawElementText(element: object): string | null {
	const children = (element as { readonly children?: unknown }).children;
	let text = '';
	if (!Array.isArray(children)) return text;
	for (const child of children as Array<{ type?: unknown; value?: unknown; source?: unknown }>) {
		// A `<style>` holds its parsed sheet, which keeps the CSS as written.
		if (child?.type === 'StyleSheet' && typeof child.source === 'string') text += child.source;
		else if (child?.type === 'JSXText' && typeof child.value === 'string') text += child.value;
		else return null;
	}
	return text;
}
