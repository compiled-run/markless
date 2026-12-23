import type { Children } from '@markless/core';
import { Box, Panel } from './box.tsrx';

// This file's other component, which the page hands a child: the child is numbered after its two.
function Frame({ children }: { readonly children?: Children }) @{
	<div>
		<Box />
		<Box />
		<div>{children}</div>
	</div>
}

export default function InsidePage() @{
	<Frame>
		<Panel />
	</Frame>
}
