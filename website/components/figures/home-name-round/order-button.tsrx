import Order from './order.tsrx';
import BUTTONS from './buttons.ink.svg?url';

type Design = 'small' | 'marker' | 'key' | 'stub' | 'sleeve';

export default function OrderButton({ design }: { design: Design }) @{
	<div data-eraser={design}>
		<Order paper="house" buttonArt={BUTTONS + '#' + design} />
		<style>
			[data-eraser] {
				--button-lettering: #41291d;
				--button-width: 13.5em;
			}

			[data-eraser="small"] {
				--button-offset: 3.25em;
				--button-lettering: var(--ink);
			}

			[data-eraser="marker"] {
				--button-width: 12.3em;
			}

			[data-eraser="key"] {
				--button-lettering: #fff6e8;
				--button-lift: 0.55em;
				--button-width: 12.65em;
			}

			[data-eraser="stub"] {
				--button-offset: 2.25em;
				--button-lift: 0.1em;
			}

			[data-eraser="sleeve"] {
				--button-width: 14.85em;
				--button-offset: 1.05em;
				--button-lift: 0.55em;
			}
		</style>
	</div>
}
