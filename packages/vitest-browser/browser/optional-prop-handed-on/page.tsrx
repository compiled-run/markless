import { computed, state } from '@markless/core';
import { Shell } from './shell.tsrx';

export default function Page() @{
	let turn = state(1);
	const page = computed(async () => ({ me: { picture: { src: `picture-${turn}` } } }));
	@try {
		<Shell me={page.me}>
			<button type="button" data-next="" onClick={() => turn++}>Next</button>
		</Shell>
	} @pending {
		<p>loading</p>
	}
}
