import { ChoiceArm } from './choice-arm.tsrx';

export function ChoicePanel({ name, onPick }: { readonly name: string; readonly onPick: (id: string) => void }) @{
	<div><ChoiceArm name={name} onPick={onPick} /></div>
}
