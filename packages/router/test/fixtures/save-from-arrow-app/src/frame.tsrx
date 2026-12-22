import type { Children } from '@markless/core';
import { Total } from './total.tsrx';

export function Frame({ children }: { readonly children?: Children }) @{
	<div>
		<Total room="framed" />
		{children}
	</div>
}
