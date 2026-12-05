import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// An @if whose test reads only its @try's async value is rendered anew by each settle of that @try.
const page = (test: string) => `
import { computed, state } from '@markless/core';

async function loadUsers(term: string) {
	return [{ id: 'a', username: term }];
}

export default function Users({ url }: { url: URL }) @{
	const term = computed(() => url.searchParams.get('search') ?? '');
	const users = computed(async () => loadUsers(term));
	let picked = state(0);
	<main>
		@try {
			@if (${test}) {
				<ul>
					@for (const user of users; key user.id) {
						<li><a href={'/users/' + user.username}>{user.username}</a></li>
					}
				</ul>
			} @else {
				<p>No users found</p>
			}
		} @pending {
			<p>Loading</p>
		}
		<button onClick={() => picked++}>{picked}</button>
	</main>
}`;

const refusals = async (test: string) =>
	(
		await compileTsrxModule({ filename: 'src/Users.tsrx', source: page(test), symbols: [] })
	).symbolModules.diagnostics
		.filter((diagnostic) => diagnostic.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED')
		.map((diagnostic) => diagnostic.message);

test('no "cannot be rebuilt" warning when the test reads only the @try value', async () => {
	expect(await refusals('users.length')).toEqual([]);
	expect(await refusals('users.length > 0')).toEqual([]);
});

test('a test that reads a prop the @try does not wait on still warns', async () => {
	expect(await refusals('url.search')).toHaveLength(1);
});
