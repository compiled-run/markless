import { computed, state } from '@markless/core';
import Box from './box.tsrx';
import Mark from './mark.tsrx';

export default function ChildrenBareTextPage() @{
	let picked = state('one');
	const shown = computed(() => `Picked ${picked}`);

	<main>
		<button type="button" onClick={() => (picked = picked === 'one' ? 'two' : 'one')}>Pick</button>
		<section data-case="alone"><Box>{shown}</Box></section>
		<section data-case="component-after"><Box>{shown}<Mark /></Box></section>
		<section data-case="element-after"><Box>{shown}<b>!</b></Box></section>
		<section data-case="wrapped"><Box><span>{shown}</span><Mark /></Box></section>
		<section data-case="component-before"><Box><Mark />{shown}</Box></section>
		<section data-case="static-text"><Box>Now: {picked}!<Mark /></Box></section>
	</main>
}
