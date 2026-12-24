import { computed } from '@markless/core';
import { loadMember } from '../../src/data.ts';
import { DoneCount, TaskList } from '../../src/panels.tsrx';

export default function Board() @{
	const member = computed(async () => loadMember());

	<main>
		@try {
			<div>
				<h1>{member.name}</h1>
				<TaskList memberId={member.id} />
				<DoneCount memberId={member.id} />
			</div>
		} @pending {
			<p>Loading</p>
		} @catch (error) {
			<p data-member-failed="">{error.message}</p>
		}
	</main>
}
