import { MiddlePick } from './middle.tsrx';

export function FarPickPanel({ open, id, onPick }: { readonly open: boolean; readonly id: string; readonly onPick: (id: string) => void }) @{
	<section data-panel={`far-${id}`}>
		@if (open) {
			<MiddlePick id={id} onPick={onPick} />
		}
	</section>
}
