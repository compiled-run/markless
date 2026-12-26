import { expect, test } from 'vitest';
import type { FoundDefects } from './shared-app.ts';

// A layout's header holds a component whose @if is decided by a prop the layout never passes, with a child component
// in its arms; the components passed to the layout as children keep their attribute updates on a built page.
export const layoutChildren: FoundDefects = {
	files: {
		'lib/Pick.tsui': `import { state } from '@markless/core';

function Glyph({ cls }: { cls?: string }) @{
	<i class={cls ? 'glyph ' + cls : 'glyph'}>*</i>
}

export function Pick({ icon }: { icon?: boolean }) @{
	let n = state(0);

	<span>
		@if (icon) {
			<button onClick={() => (n = n + 1)}><Glyph cls="big" /></button>
		} @else {
			<button onClick={() => (n = n + 1)}><Glyph />Pick</button>
		}
	</span>
}
`,
		'lib/Frame.tsui': `import type { Children } from '@markless/core';
import { Pick } from './Pick.tsui';

export function Frame({ children }: { children?: Children }) @{
	<div>
		<header><Pick /></header>
		<section>{children}</section>
	</div>
}
`,
		'lib/Toggle.tsui': `import { state } from '@markless/core';

export function Toggle() @{
	let open = state(false);

	<div>
		<button aria-expanded={open} onClick={() => (open = !open)}>Toggle</button>
		<p data-panel hidden={!open}>Panel</p>
	</div>
}
`,
		'pages/framed.tsui': `import { Frame } from '../lib/Frame.tsui';
import { Toggle } from '../lib/Toggle.tsui';

export default function Framed() @{
	<Frame>
		<Toggle />
	</Frame>
}
`,
	},
	tests({ visit }) {
		test("a component passed as a layout's children updates its attributes beside an @if decided by an absent prop", async () => {
			await visit('/framed', async (page) => {
				const toggle = page.getByRole('button', { name: 'Toggle' });
				await toggle.click();
				await expect.poll(() => page.locator('[data-panel]').isHidden()).toBe(false);
				await expect.poll(() => toggle.getAttribute('aria-expanded')).toBe('true');
				await toggle.click();
				await expect.poll(() => page.locator('[data-panel]').isHidden()).toBe(true);
				await expect.poll(() => toggle.getAttribute('aria-expanded')).toBe('false');
			});
		});
	},
};
