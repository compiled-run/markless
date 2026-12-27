import { expect, test } from 'vitest';
import { transformTsrxModule } from '../src/transform.ts';

const LAYOUT = `import { state } from '@markless/core';
function Item({ title, children }) @{ <section title={title}>{children}</section> }
export function Layout({ children }) @{
	let open = state(false);
	<div>
		<Item title="fixed title"><p>authored child text</p></Item>
		<Item title={open ? 'shown' : 'hidden'}><b>second child</b></Item>
		<button onClick={() => { open = !open; }}>Toggle</button>
		{children}
	</div>
}`;

test('render data places a child without its authored markup or the text of a prop it has the value of', async () => {
	const result = await transformTsrxModule({
		filename: '/app/src/layout.tsui',
		source: LAYOUT,
		environment: 'client',
		symbols: [],
		buildMode: 'client',
	});
	const sources = result.virtualModules
		.filter((module) => module.type.startsWith('render-data'))
		.map((module) => module.source);

	expect(sources.length).toBeGreaterThan(0);
	const whole = sources.join('\n');
	expect(whole).toContain('"value":"fixed title"');
	expect(whole).not.toContain('static-markup');
	expect(whole).not.toContain('"source":"\\"fixed title\\""');
	expect(whole).toContain("open ? 'shown' : 'hidden'");
});
