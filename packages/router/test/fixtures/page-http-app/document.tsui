import type { Children } from '@markless/core';
import { Html, type HttpContext } from '@markless/router';

export default function Document({
	children,
	http,
}: {
	readonly children?: Children;
	readonly http: HttpContext;
}) @{
	const visitor =
		http.url.pathname === '/visitor/document'
			? ((http.locals as { requestId?: string }).requestId ?? 'none')
			: '';
	<Html>
		<head>
			<meta charset="utf-8" />
			<meta name="visitor" content={visitor} />
		</head>
		<body>{children}</body>
	</Html>
}
