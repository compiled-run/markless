import type { Children } from '@markless/core';
import { Pick } from './pick.tsrx';

export function Frame({ children }: { children?: Children }) @{
	<div>
		<header><Pick /></header>
		<main>{children}</main>
	</div>
}
