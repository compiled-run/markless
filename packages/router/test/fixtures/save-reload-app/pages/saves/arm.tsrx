import { computed } from '@markless/core';
import { loadMember } from '../../src/data.ts';
import { DoneCount, TaskList } from '../../src/panels.tsrx';

export default function BoardInArm() @{
	const member = computed(async () => loadMember());

	<main>
		@try {
			@if (member.admin) {
				<div>
					<h1>{member.name}</h1>
					<TaskList memberId={member.id} />
					<DoneCount memberId={member.id} />
				</div>
			} @else {
				<p>No access</p>
			}
		} @pending {
			<p>Loading</p>
		} @catch (error) {
			<p data-member-failed="">{error.message}</p>
		}
	</main>
}
