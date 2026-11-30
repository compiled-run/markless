import type { Children } from '@markless/core';
import { Link } from '@markless/router';

export default function Shell({ children }: { children?: Children }) @{
	<div>
		<header><Link href="/">home</Link></header>
		<div>{children}</div>
	</div>
}
