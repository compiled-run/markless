import { choice } from './choice.tsrx';
import { pair } from './pair.tsrx';

export function BothPanel() @{
	const c = choice();
	const p = pair();
	<section>
		<p data-shown>{c.value}</p>
		<p data-pair>{p.left}</p>
		<button type="button" data-left onClick={() => (p.left = 'l1')}>left</button>
	</section>
}
