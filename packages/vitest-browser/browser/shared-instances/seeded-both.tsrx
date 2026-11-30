import { choice } from './choice.tsrx';
import { pair } from './pair.tsrx';

export function SeededBothPanel() @{
	const c = choice();
	const p = pair();
	c.value = 'seeded';
	<section>
		<p data-shown>{c.value}</p>
		<p data-pair>{p.left}</p>
	</section>
}
