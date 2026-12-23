import { Box, Panel } from './box.tsrx';

// This file's other component: the page's own children are numbered after its two.
function Pair() @{
	<div>
		<Box />
		<Box />
	</div>
}

export default function BesidePage() @{
	<main>
		<Pair />
		<Panel />
	</main>
}
