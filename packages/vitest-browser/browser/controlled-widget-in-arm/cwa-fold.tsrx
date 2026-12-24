import { state } from '@markless/core';
import { FoldContent, FoldMark, FoldRoot, FoldTrigger } from '../arm-widget-callback-slot/fold-family.tsrx';

function Extra({ name }: { readonly name: string }) @{
	let presses = state(0);

	<button type="button" data-extra onClick={() => presses++}>{`${name} ${presses}`}</button>
}

export default function Fold({ name }: { readonly name: string }) @{
	let showing = state(false);
	let hasExtra = state(false);

	<section data-name={name} data-showing={showing ? 'yes' : 'no'}>
		<FoldRoot open={showing} onChange={(open: boolean) => (showing = open)}>
			<FoldTrigger>More</FoldTrigger>
			<FoldContent>
				Details
				@if (hasExtra) {
					<Extra name={name} />
				}
				<FoldMark />
			</FoldContent>
		</FoldRoot>
		<button type="button" data-add onClick={() => (hasExtra = !hasExtra)}>Extra</button>
		<button type="button" data-close onClick={() => (showing = false)}>Close</button>
	</section>
}
