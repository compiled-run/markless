import { state } from '@markless/core';
import type { File } from './file.ts';

export default function Picture({ file }: { readonly file: File }) @{
	let url = state('');

	<div data-frame>
		<button type="button" data-open onClick={() => (url = `${file.id}.png`)}>Open</button>
		@if (url !== '') {
			<b>{url}</b>
		}
	</div>
}
