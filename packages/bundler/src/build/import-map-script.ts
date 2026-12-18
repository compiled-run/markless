/** The `<script type="importmap">` for `importMap`; a response under a nonce policy passes its nonce so the map may run. */
export function importMapScript(
	importMap: { readonly imports: Record<string, string> },
	nonce?: string,
): string {
	return `<script type="importmap"${nonce ? ` nonce="${nonce}"` : ''}>${JSON.stringify(importMap).replaceAll('<', '\\u003c')}</script>`;
}
