import { computed } from '@markless/core';
import { stageTotal } from '../server/notes.ts';

export default function StageReader(props: { stage: string }) @{
	const total = computed(async () => stageTotal(props.stage));

	@try {
		<p data-stage>{total}</p>
	} @pending {
		<p>Loading</p>
	}
}
