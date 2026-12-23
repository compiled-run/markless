import { state } from '@markless/core';

export default function Finder() @{
	let items = state<string[]>([]);
	let loading = state(false);

	<section class="finder">
		<button data-fill onClick={() => (items = ['one'])}>fill</button>
		<button data-clear onClick={() => (items = [])}>clear</button>
		<button data-load onClick={() => (loading = !loading)}>load</button>
		@for (const item of items; key item) {
			<p>{item}</p>
		} @empty {
			<p title={loading ? 'busy' : 'idle'}>{loading ? 'Loading' : 'Nothing found'}</p>
		}
	</section>
}
