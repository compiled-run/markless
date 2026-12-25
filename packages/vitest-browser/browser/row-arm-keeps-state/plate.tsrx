import { Badge } from './panel.tsrx';

export function Plate({ open, label }: { readonly open: boolean; readonly label: string }) @{
	<section>@if (open) { <Badge tone={label} /> } @else { <b data-shut>shut</b> }</section>
}
