import type { Children } from '@markless/core';
import { computed } from '@markless/core';
import { Link } from '@markless/router';
import { load } from '../src/store.ts';

export default function Side({ children }: { children?: Children }) @{
	const data = computed(async () => load());

	<main>
		@try {
			<ul>
				@for (const item of data.items; key item.id) {
					<li>
						<Link href="/[owner]/items/[id]" params={{ owner: data.owner.username, id: item.id }}>
							{item.title}
						</Link>
					</li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
		<div>{children}</div>
	</main>
}
