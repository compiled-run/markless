import { Pick } from './icons.tsrx';
import { IconPanel } from './panels.tsrx';

export function Middle({ open, label }: { readonly open: boolean; readonly label: string }) @{
	<div>
		<IconPanel open={open} label={label} />
	</div>
}

export function MiddlePick({ id, onPick }: { readonly id: string; readonly onPick: (id: string) => void }) @{
	<p><Pick id={id} onPick={onPick} /></p>
}
