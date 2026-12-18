import { returnStore } from './return-store.tsrx';

type Row = { key: string; title: string };

export default function StoreRowLink({ row }: { row: Row }) @{
	const store = returnStore();

	<li data-row={row.key}>
		@if (store.box.returning === row.key) {
			<a el={store.links} href={`#${row.key}`} data-link={row.key} attach={(link) => {
				link.setAttribute('data-attached', 'yes');
				link.focus();
			}}>{row.title}</a>
		} @else {
			<a el={store.links} href={`#${row.key}`} data-link={row.key}>{row.title}</a>
		}
	</li>
}
