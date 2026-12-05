import { computed } from '@markless/core';

export default function Header() @{
	const me = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 300));
		return null as { username: string; name: string | null; admin: boolean } | null;
	});

	<header>
		@try {
			@if (!me) {
				<a data-login href="/login">Log In</a>
			} @else if (me.admin) {
				<a href={`/admin/${me.username}`}>Admin</a>
			} @else {
				<a href={`/users/${me.username}`}>Me</a>
			}
		} @pending {
			<span>wait</span>
		} @catch (error) {
			<span data-error>{error.message}</span>
		}
	</header>
}
