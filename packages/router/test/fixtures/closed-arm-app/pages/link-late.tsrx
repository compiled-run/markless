import { computed } from '@markless/core';
import { Link } from '@markless/router';

export default function Header() @{
	const me = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 300));
		return null as { username: string; name: string | null; admin: boolean } | null;
	});

	<header>
		@try {
			@if (me) {
				<Link href="/users/[username]" params={{ username: me.username }}>Me</Link>
			} @else {
				<a data-login href="/login">Log In</a>
			}
		} @pending {
			<span>wait</span>
		} @catch (error) {
			<span data-error>{error.message}</span>
		}
	</header>
}
