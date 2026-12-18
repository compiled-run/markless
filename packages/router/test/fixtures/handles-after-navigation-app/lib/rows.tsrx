import { element, shared } from '@markless/core';

export type Item = { readonly key: string; readonly href: string };

export const listRows = shared(
	() => {
		const rows = element<HTMLAnchorElement[]>();
		return { rows };
	},
	{ scope: 'app' },
);

export default function Rows({ items }: { readonly items: readonly Item[] }) @{
	<ul>
		@for (const item of items; key item.key) {
			<Row item={item} />
		}
	</ul>
}

function Row({ item }: { readonly item: Item }) @{
	const list = listRows();
	<li>
		<a el={list.rows} href={item.href} data-key={item.key} data-markless-router-scroll="manual">{item.key}</a>
	</li>
}
