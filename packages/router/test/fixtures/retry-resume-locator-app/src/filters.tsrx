import { state } from '@markless/core';

export default function Filters({ options, chosen }: { readonly options: readonly string[]; readonly chosen: string }) @{
	let open = state(false);
	<div>
		<button type="button" data-filters onClick={() => (open = !open)}>Trade {chosen}</button>
		<ul hidden={!open}>
			@for (const option of options; key option) {
				<li>{option}</li>
			}
		</ul>
		<noscript>
			<button type="submit"><span>Show jobs</span></button>
		</noscript>
	</div>
}
