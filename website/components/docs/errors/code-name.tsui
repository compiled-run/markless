// A long code may wrap only after an underscore, never inside a word; <wbr> keeps a copied code intact.
export default function CodeName({ code }: { readonly code: string }) @{
	const words = code.split('_').map((text, index, all) => ({ id: 'w' + index, text: index < all.length - 1 ? text + '_' : text }));
	<code class="code-name">
		@for (const word of words; key word.id) {
			{word.text}
			<wbr />
		}
		<style>
			.code-name {
				padding: 0;
				background: none;
				color: inherit;
				font: inherit;
				overflow-wrap: break-word;
			}
		</style>
	</code>;
}
