export type Person = { readonly id: string; readonly open: boolean; readonly vip: boolean; readonly name: string };

export function Imported({ person }: { readonly person: Person }) @{
	<div>@if (person.open) { <em>open {person.name}</em> } @else { <b>shut</b> }</div>
}
