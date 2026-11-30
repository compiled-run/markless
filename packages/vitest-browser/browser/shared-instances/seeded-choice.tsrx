import { choice } from './choice.tsrx';

export function SeededChoicePanel() @{
	const c = choice();
	c.value = 'seeded';
	<section>
		<p data-shown>{c.value}</p>
		<button type="button" data-manual onClick={() => (c.value = 'manual')}>manual</button>
		<button type="button" data-auto onClick={() => (c.value = 'auto')}>auto</button>
	</section>
}
