import { computed } from '@markless/core';
import { signInName } from '../server/account.ts';

export default function SignIn() @{
	const page = computed(async () => signInName());

	<main>
		@try {
			<p data-sign-in>{page}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
