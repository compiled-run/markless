import { state } from '@markless/core';

function Picture({ id }: { readonly id: string }) @{
	let preview = state('');
	const picture = id ? 'stored-' + id : '';

	<div data-picture={id}>
		<p data-chain>
			@if (preview) { <b>{preview}</b> } @else if (picture) { <i>{picture}</i> } @else { <u>none</u> }
		</p>
		<p data-both>
			@if (preview && picture) { <b>both</b> } @else { <u>not both</u> }
		</p>
		<button onClick={() => (preview = preview ? '' : 'new')}>toggle</button>
	</div>
}

export default function PicturePage() @{
	<main>
		<Picture id="a" />
		<Picture id="" />
	</main>
}
