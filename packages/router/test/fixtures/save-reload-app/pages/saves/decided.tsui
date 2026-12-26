import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadCount, toggleTask } from '../../src/data.ts';

function Total({ done }: { done: number }) @{
	<output>{done}</output>
}

export default function BoardByRole({ http }: PageProps) @{
	const admin = http.request.headers.get('x-role') === 'admin';
	const count = computed(async () => loadCount(1));

	<main>
		<button data-save="" onClick={() => toggleTask(2)}>Save</button>
		@try {
			<div>
				@if (admin) {
					<section data-arm="if">
						<i data-done={count.done}>{count.done}</i>
						<Total done={count.done} />
					</section>
				} @else {
					<section data-arm="else">
						<i data-done={count.done}>{count.done}</i>
						<Total done={count.done} />
					</section>
				}
				@switch (admin) {
					@case true: {
						<section data-arm="case">
							<i data-done={count.done}>{count.done}</i>
							<Total done={count.done} />
						</section>
					}
					@default: {
						<section data-arm="default">
							<i data-done={count.done}>{count.done}</i>
							<Total done={count.done} />
						</section>
					}
				}
			</div>
		} @pending {
			<p>Counting</p>
		}
	</main>
}
