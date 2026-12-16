export default function policy(http: import('@markless/router').MiddlewareHttpContext) {
	if (!/(?:^|; )policy=nonce(?:;|$)/.test(http.request.headers.get('cookie') ?? '')) return;
	const nonce = btoa(crypto.randomUUID());
	http.response.headers.set(
		'content-security-policy',
		`default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'nonce-${nonce}'`,
	);
}
