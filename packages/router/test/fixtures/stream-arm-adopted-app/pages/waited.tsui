import { computed } from '@markless/core';
import { slowValue } from '../lib/value.ts';

export default function Waited() @{
	const user = computed(async () => slowValue('waited'));

	<main>
		@try {
			<p class="profile">{user.text}</p>
		} @catch {
			<p class="profile">failed</p>
		}
	</main>
}
