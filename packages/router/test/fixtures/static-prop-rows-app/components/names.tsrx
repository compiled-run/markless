type Person = { readonly id: string; readonly name: string; readonly away?: boolean };

export function Names({
	tag,
	tone,
	marks,
	note,
	items,
}: {
	readonly tag: string;
	readonly tone: string;
	readonly marks: boolean;
	readonly note?: string;
	readonly items: ReadonlyArray<Person>;
}) @{
	<ul data-names={tag}>
		@for (const item of items; key item.id) {
			<li title={tone} data-id={`${tag}-${item.id}`}>
				{tag} {item.name}<i>{note}</i>
				@if (marks) {
					<b>{tag}</b>
				}
			</li>
		}
	</ul>
}

export function Relay({ tag, items }: { readonly tag: string; readonly items: ReadonlyArray<Person> }) @{
	<section><Names tag={tag} tone="warm" marks={true} items={items} /></section>
}
