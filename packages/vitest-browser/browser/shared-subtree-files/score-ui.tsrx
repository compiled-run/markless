import { score } from './score.tsrx';

export function Board() @{
	<p data-board>{score.doubled}</p>
}

export function Badge() @{
	<div>
		<button type="button" data-bump onClick={() => (score.points = score.points + 1)}>Bump</button>
		<b data-badge>{score.doubled}</b>
	</div>
}
