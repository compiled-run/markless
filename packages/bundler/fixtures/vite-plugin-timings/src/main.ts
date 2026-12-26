import { render } from '@markless/core';
import { App } from './root.tsui';

await render(App, { target: document.querySelector('#app')! });
