import { render } from '@markless/web/render';
import { App } from './root.tsui';

const target = document.querySelector('#main');
if (!target) {
	throw new Error('Expected #main target for Markless benchmark.');
}

await render(App, { target });
