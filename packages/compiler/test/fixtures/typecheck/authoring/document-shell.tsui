import type { Children } from '@markless/core';

function Shell(props: { readonly children?: Children }): unknown {
	return props.children;
}

export default function Document({ children }: { readonly children?: Children }) @{
	<Shell>
		<head>
			<meta charset="utf-8" />
			<meta name="viewport" content="width=device-width, initial-scale=1" />
			<link rel="stylesheet" href="/styles/global.css" />
		</head>
		<body>{children}</body>
	</Shell>
}
