const POLICY_HEADERS = ['content-security-policy', 'content-security-policy-report-only'];
// The directives a browser checks an inline <script> against, most specific first (CSP3 "effective directive" fallback).
const INLINE_SCRIPT_DIRECTIVES = ['script-src-elem', 'script-src', 'default-src'];
const NONCE_SOURCE = /^'nonce-([A-Za-z0-9+/_=-]+)'$/i;

/** The nonce the response's Content-Security-Policy lets inline scripts run with, so the page's own scripts can carry it. */
export function inlineScriptNonce(headers: Headers | undefined): string | undefined {
	for (const name of POLICY_HEADERS) {
		for (const policy of headers?.get(name)?.split(',') ?? []) {
			const nonce = policyNonce(policy);
			if (nonce) return nonce;
		}
	}
	return undefined;
}

function policyNonce(policy: string): string | undefined {
	const directives = new Map<string, string[]>();
	for (const directive of policy.split(';')) {
		const [name, ...sources] = directive.trim().split(/\s+/);
		if (name && !directives.has(name.toLowerCase())) directives.set(name.toLowerCase(), sources);
	}
	const governing = INLINE_SCRIPT_DIRECTIVES.find((name) => directives.has(name));
	if (!governing) return undefined;
	for (const source of directives.get(governing)!) {
		const nonce = NONCE_SOURCE.exec(source)?.[1];
		if (nonce) return nonce;
	}
	return undefined;
}

/** ` nonce="…"` for an inline <script> or <style>, or nothing when the response has no nonce policy. */
export function nonceAttribute(nonce: string | undefined): string {
	return nonce ? ` nonce="${nonce}"` : '';
}
