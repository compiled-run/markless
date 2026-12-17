import Action from './action.tsrx';

export type Item = {
	readonly key: string;
	readonly title: string;
	readonly form: { readonly path: string; readonly fields: Readonly<Record<string, string>> };
	readonly consequence: string | null;
};

export default function Rows({ items }: { readonly items: readonly Item[] }) @{
	<ul data-rows>
		@for (const item of items; key item.key) {
			<Row item={item} />
		}
	</ul>
}

function Row({ item }: { readonly item: Item }) @{
	<li data-key={item.key}>
		<span data-title>{item.title}</span>
		<Action form={item.form} consequence={item.consequence} />
	</li>
}
