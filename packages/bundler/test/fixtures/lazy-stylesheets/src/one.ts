import { render } from '@markless/core';
import './one.css';
import Page from './page.tsui';

await render(Page, { target: document.querySelector('#app')! });
