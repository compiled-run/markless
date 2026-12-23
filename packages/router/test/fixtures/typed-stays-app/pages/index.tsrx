import type { PageProps } from '@markless/router';
import { sendLater } from '../src/later.ts';

export default function Search({ url }: PageProps) @{
	const asked = url.searchParams.get('q') ?? '';
	const sort = url.searchParams.get('sort') ?? 'name';
	const size = url.searchParams.get('size') ?? 'any';

	<main data-page="search">
		<h1>Search</h1>
		<form
			action="/"
			method="get"
			data-form
			onInput={(event) => (event.target as HTMLInputElement).name === 'q' && sendLater(event.currentTarget as HTMLFormElement)}
		>
			<input type="search" name="q" aria-label="Search" value={asked} data-q />
			<textarea aria-label="Remark" data-remark>{`about ${asked}`}</textarea>
			<select name="sort" aria-label="Sort" data-sort>
				@if (asked) {
					<option value="best" selected={sort === 'best'}>Best match</option>
				}
				<option value="name" selected={sort === 'name'}>Name</option>
				<option value="date" selected={sort === 'date'}>Date</option>
			</select>
			<label><input type="radio" name="size" value="any" checked={size === 'any'} data-size="any" />Any</label>
			<label><input type="radio" name="size" value="small" checked={size === 'small'} data-size="small" />Small</label>
			<label><input type="checkbox" value="yes" aria-label="Open" data-open /> Open</label>
			<input aria-label="Echo" value={`echo ${asked}`} data-echo />
			<button data-send>Search</button>
		</form>
		@if (asked) {
			<p>
				<input aria-label="Note" name="extra" data-extra />
			</p>
		} @else {
			<div>
				<input aria-label="Note" name="extra" data-extra />
			</div>
		}
		<p data-results>{`results for ${asked}`}</p>
		<a href="/two" data-to-two>Two</a>
	</main>
}
