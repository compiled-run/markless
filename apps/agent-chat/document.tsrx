import type { Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
			<meta name="viewport" content="width=device-width, initial-scale=1" />
			<title>agent-chat</title>
		</head>
		<body>
			{children}
			<footer>
				agent-chat is an unofficial client based on the T3 Code source code. It is not affiliated
				with or endorsed by T3 Tools Inc.
			</footer>
		</body>
	</Html>
}
