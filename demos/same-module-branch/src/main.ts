import { render } from '@markless/core';
import App from './App.tsui';

const app = document.querySelector('#app');
if (!app) {
	throw new Error('Expected #app target for the same-module branch CSR render.');
}

await render(App, { target: app });
