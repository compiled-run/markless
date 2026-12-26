type Row = { key: string; title: string };

export default function LateRowLink({ row, returning }: { row: Row; returning: string }) @{
	<li data-row={row.key}>
		@if (returning === row.key) {
			<a href={`#${row.key}`} data-link={row.key} attach={(link) => {
				link.setAttribute('data-attached', 'yes');
				link.focus();
			}}>{row.title}</a>
		} @else {
			<a href={`#${row.key}`} data-link={row.key}>{row.title}</a>
		}
	</li>
}
