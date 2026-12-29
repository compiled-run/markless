import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function targetsOf(markup: string) {
	const compiled = await compileTsrxModule({
		filename: 'src/page.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
export default function Page() @{
	let n = state(0);
	<main>${markup}<button onClick={() => { n += 1; }}>next</button></main>
}
`,
	});
	return compiled.protocolView.domUpdates.map(({ target }) => ('name' in target ? `${target.kind} ${target.name}` : target.kind));
}

test.each([
	['<input type="checkbox" indeterminate={n === 1} checked={n === 2} />', ['property indeterminate', 'property checked']],
	['<video muted={n === 1} volume={n} currentTime={n} playbackRate={n} defaultPlaybackRate={n} title={String(n)} />', ['property muted', 'property volume', 'property currentTime', 'property playbackRate', 'property defaultPlaybackRate', 'attribute title']],
	['<audio srcObject={n} />', ['property srcObject']],
	['<div scrollTop={n} scrollLeft={n} />', ['property scrollTop', 'property scrollLeft']],
])('%s writes the property', async (markup, targets) => {
	expect(await targetsOf(markup)).toEqual(targets);
});

test.each([
	['<my-player volume={n} muted={n === 1} scrollTop={n} />', ['attribute volume', 'attribute muted', 'attribute scrollTop']],
	['<div volume={n} indeterminate={n === 1} />', ['attribute volume', 'attribute indeterminate']],
])('%s keeps the attribute the element reads itself', async (markup, targets) => {
	expect(await targetsOf(markup)).toEqual(targets);
});
