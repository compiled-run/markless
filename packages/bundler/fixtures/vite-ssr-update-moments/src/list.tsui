import { state } from '@markless/core';
import { note } from './log.ts';

export function List({ name, tag }: { readonly name: string; readonly tag: string }) @{
	let items = state(['a', 'b']);

	<section class="list" data-name={name}>
		<ul data-list={name} data-tag={tag} onBeforeUpdate={(list) => note('before', list)} onAfterUpdate={(list) => note('after', list)}>
			@for (const item of items; key item) {
				<li onBeforeRemove={(row) => note('remove', row)}>{item}</li>
			}
		</ul>
		<button class="add" onClick={() => (items = [...items, `n${items.length}`])}>add</button>
		<button class="drop" onClick={() => (items = items.slice(1))}>drop</button>
	</section>
}
