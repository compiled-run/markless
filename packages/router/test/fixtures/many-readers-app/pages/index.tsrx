import { state } from '@markless/core';
import { Score } from '../src/score.tsrx';
import { Meter } from '../src/meter.tsrx';
import { Badge } from '../src/badge.tsrx';
import { Hint } from '../src/hint.tsrx';

export default function Page() @{
	let points = state(0);

	<main>
		<button data-add onClick={() => points++}>{'Add a point'}</button>
		<Score points={points} />
		<Meter points={points} />
		<Badge points={points} />
		<Hint points={points} />
	</main>;
}
