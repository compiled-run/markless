import { computed, state } from '@markless/core';

export default function SignOut() @{
	let signedIn = state(true);
	const me = computed(async () => (signedIn ? { username: 'kody', name: null as string | null } : null));

	<header>
		@try {
			<nav>
				@if (me) {
					<a data-me href={`/users/${me.username}`}>{me.name ?? me.username}</a>
				} @else {
					<a data-login href="/login">Log In</a>
				}
				<button type="button" data-sign-out onClick={() => (signedIn = false)}>Sign out</button>
			</nav>
		} @pending {
			<span>wait</span>
		} @catch (error) {
			<span data-error>{error.message}</span>
		}
	</header>
}
