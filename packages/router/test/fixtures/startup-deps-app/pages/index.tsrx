import { state } from '@markless/core';
import { describe } from '../src/describe.ts';

export default function Page() @{
	let summary = state('');

	<main>
		<button data-describe onClick={() => (summary = describe('/guide/', { pages: 2 }))}>{'Describe'}</button>
		<output data-summary>{summary}</output>
	</main>;
}
