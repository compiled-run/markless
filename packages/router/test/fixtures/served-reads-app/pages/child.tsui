import { computed } from '@markless/core';
import { loadRow, type Row } from '../src/rows.ts';

function Badge({ user }: { readonly user: Row }) @{
	<span data-name>{user.name}</span>
}

export default function ChildPage() @{
	const user = computed(async () => loadRow());

	<main>
		@try {
			<Badge user={user} />
		} @pending {
			<p>Loading</p>
		}
	</main>
}
