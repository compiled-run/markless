import { computed } from '@markless/core';
import { loadProfile } from '../lib/load.ts';

// The page loads the whole account row and shows only the name.
export default function Profile() @{
	const profile = computed(async () => loadProfile());

	<main data-page="profile">
		@try {
			<p data-name>{profile.name}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
