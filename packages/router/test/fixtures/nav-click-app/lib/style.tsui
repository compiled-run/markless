import { shared, state } from '@markless/core';

export const style = shared(() => {
	const s = state({ name: 'new-york' });
	return s;
});

export function StylePicker() @{
	const s = style();
	<p>
		<output data-style>{s.name}</output>
		<button type="button" data-pick onClick={() => (s.name = 'default')}>default</button>
	</p>
}
