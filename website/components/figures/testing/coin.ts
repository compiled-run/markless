// What the testing figure prints: the page's coin block, the test at the top of the page, and Vitest's own failure when a bump gives five coins.

export const COMPONENT = ['coin-block.tsui', "import { state } from '@markless/core';", '', 'export default function CoinBlock() @{', '\tlet coins = state(0);', '\tlet isEmpty = state(false);', '', '\tfunction bump() {', '\t\tif (isEmpty) return;', '\t\tcoins++;', '\t\tisEmpty = true;', '\t}'];

/** The line in bump() that adds the coin, as written and as broken by a click. */
export const HANDLER = { ok: 'coins++;', broken: 'coins += 5;' };

export const TEST = ['coin-block.browser.ts', "import { render } from '@markless/vitest-browser';", "import { expect, test } from 'vite-plus/test';", "import { page } from 'vite-plus/test/browser';", "import CoinBlock from './coin-block.tsui';", '', "test('a bump pops one coin', async () => {", '\tawait render(CoinBlock);', "\tconst block = page.getByRole('button', { name: 'Coin block' });", '\tawait block.click();', "\tconst score = page.getByRole('status');", "\tawait expect.element(score).toHaveTextContent('Coins: 1');", '});'];

/** What Vitest printed for this expectation with `coins += 5` (a real run, Vitest 5.0.5 in Chromium). */
export const FAILURE = 'Error: expect(element).toHaveTextContent()\nExpected element to have text content:\n  Coins: 1\nReceived:\n  Coins: 5';
