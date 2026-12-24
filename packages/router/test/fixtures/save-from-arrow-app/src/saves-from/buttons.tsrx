import { addVisit } from './visits.ts';

export function OwnSave() @{
	<button type="button" data-press="child" onClick={() => addVisit()}>Child</button>
}

export function HandedSave({ onSave }: { readonly onSave: () => void }) @{
	<button type="button" data-press="handed" onClick={onSave}>Handed</button>
}

export function CalledSave({ onSave }: { readonly onSave: () => void }) @{
	<button type="button" data-press="called" onClick={() => onSave()}>Called</button>
}
