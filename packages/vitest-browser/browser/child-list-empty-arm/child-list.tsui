import { state } from '@markless/core';

export function ChildList() @{
	let items = state<string[]>([]);
	let loading = state(false);
	<div>
		<button data-fill onClick={() => (items = ['one'])}>fill</button>
		<button data-clear onClick={() => (items = [])}>clear</button>
		<button data-load onClick={() => (loading = !loading)}>load</button>
		@for (const item of items; key item) {
			<p data-item>{item}</p>
		} @empty {
			<p data-none title={loading ? 'busy' : 'idle'}>{loading ? 'Loading...' : 'Nothing found'}</p>
		}
	</div>
}
