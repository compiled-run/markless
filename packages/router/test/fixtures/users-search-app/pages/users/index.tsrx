import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { Link } from '@markless/router';
import Shell from '../../components/shell.tsrx';
import { imageSrc, loadUsers } from '../../src/data.ts';
import * as search from '../../src/search.ts';

export default function Users({ url }: PageProps) @{
	const term = computed(() => url.searchParams.get('search') ?? '');
	const users = computed(async () => loadUsers(term));

	<Shell>
		<form method="get" action="/users" onSubmit={search.submit}>
			<input data-search type="search" name="search" aria-label="Search" />
			<button type="submit" data-go>Go</button>
		</form>
		<main>
			@try {
				@if (users.length) {
					<ul>
						@for (const user of users; key user.id) {
							<li>
								<Link href="/users/[username]" params={{ username: user.username }} aria-label={`${user.name || user.username} profile`}>
									<img alt={user.name ?? user.username} src={imageSrc(user.imageKey)} />
									@if (user.name) {
										<span>{user.name}</span>
									}
									<span>{user.username}</span>
								</Link>
							</li>
						}
					</ul>
				} @else {
					<p data-none>No users found</p>
				}
			} @pending {
				<p>Loading users</p>
			}
		</main>
	</Shell>
}
