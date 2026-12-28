import { render } from '@markless/core';
import './two.css';
import Page from './page.tsui';

await render(Page, { target: document.querySelector('#app')! });
