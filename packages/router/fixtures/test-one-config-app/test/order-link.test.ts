import { renderToString } from '@markless/core';
import { expect, test } from 'vite-plus/test';
import OrderLink from '../components/OrderLink.tsui';

test('a component with a typed route link renders its href', async () => {
	const html = await renderToString(OrderLink, { props: { id: '42' } });
	expect(html).toContain('href="/orders/42"');
	expect(html).toContain('Order 42');
});
