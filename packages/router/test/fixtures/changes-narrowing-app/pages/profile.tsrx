import { computed } from '@markless/core';
import { loadProfile } from '../lib/memory.ts';

export default function Profile() @{
	const name = computed(async () => loadProfile());

	<main data-page="profile">
		@try {
			<p data-name>{name}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
