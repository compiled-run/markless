import { StarIcon } from './icons.tsrx';

export function FixedPanel({ open }: { readonly open?: boolean }) @{
	<section data-panel="fixed">
		@if (open) {
			<StarIcon tone="fixed" />
		}
	</section>
}
