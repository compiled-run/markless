import type { Children } from '@markless/core';
import { Html } from '@markless/router';
import './styles/app.css';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
			<meta name="viewport" content="width=device-width, initial-scale=1" />
			<title>{'Vendor dispatch'}</title>
		</head>
		<body>{children}</body>
	</Html>
}
