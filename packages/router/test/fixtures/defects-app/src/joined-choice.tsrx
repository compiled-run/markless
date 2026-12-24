import { Choice } from './choice.tsrx';

function JoinedTag({ id }: { readonly id: string }) @{
	<b data-joined-tag>{id}</b>
}

export function JoinedLabel({ name }: { readonly name: string }) @{
	<p><JoinedTag id={name + '-label'} /></p>
}

export function JoinedChoice({ name, onPick }: { readonly name: string; readonly onPick: (id: string) => void }) @{
	<section><Choice id={name + '-c'} onPick={onPick} /></section>
}
