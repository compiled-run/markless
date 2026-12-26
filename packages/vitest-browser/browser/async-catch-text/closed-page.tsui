import { computed, state } from '@markless/core';
import { loadReport } from './service.ts';

export function ClosedPage() @{
	<Board label={{ name: 'desk' }} />
}

function Board({ label }: { label: { name: string } }) @{
	let open = state(false);
	let user = state({ name: 'Ada' });
	const place = { name: 'hall' };
	const report = computed(async () => await loadReport('first'));

	<section>
		<button type="button" data-open onClick={() => (open = !open)}>Open</button>
		<button type="button" data-rename onClick={() => (user = { name: 'Bo' })}>Rename</button>
		<p data-grouped>{(user).name} {(label).name}</p>
		@if (open) {
			<div>
				<p data-names>{(user as { name: string }).name} {(label as { name: string }).name} {(place as { name: string }).name}</p>
				<b data-user>{(user as { name: string }).name}</b>
				<b data-label>{(label as { name: string }).name}</b>
				@try {
					<p data-ok>{report}</p>
				} @pending {
					<p data-pending>Loading</p>
				} @catch (error) {
					<ul>
						<li data-form>{error.message}</li>
						<li data-form>{(error as Error).message}</li>
						<li data-form>{(error satisfies Error).message}</li>
						<li data-form>{error!.message}</li>
						<li data-form>{(error).message}</li>
						<li data-form>{((error as unknown) as Error).message.trim()}</li>
						<li data-form>{String(error)}</li>
						<li data-form>{String((error as Error).message)}</li>
					</ul>
				}
			</div>
		}
	</section>
}
