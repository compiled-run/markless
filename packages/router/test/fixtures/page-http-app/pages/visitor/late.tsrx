import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { holdVisitorArm, visitorArmData } from '../../src/visitor-gate.ts';

export default function LateVisitor({ http }: PageProps) @{
	holdVisitorArm();
	const { requestId } = http.locals as { requestId?: string };
	const data = computed(async () => await visitorArmData());

	<main data-page="visitor-late">
		@try {
			<div data-late-visitor>
				<p>{requestId}</p>
				<p>{data.ready}</p>
			</div>
		} @pending {
			<p data-pending>waiting</p>
		}
	</main>
}
