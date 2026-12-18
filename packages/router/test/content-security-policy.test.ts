import { describe, expect, it } from 'vitest';
import { inlineScriptNonce } from '../src/vite/runtime/content-security-policy.ts';

const policy = (value: string) => new Headers({ 'content-security-policy': value });

describe('the nonce a policy lets inline scripts run with', () => {
	it('reads it from script-src', () => {
		expect(inlineScriptNonce(policy("default-src 'self'; script-src 'self' 'nonce-abc+/='"))).toBe(
			'abc+/=',
		);
	});

	it('prefers script-src-elem, then script-src, then default-src, as a browser does', () => {
		expect(inlineScriptNonce(policy("script-src 'nonce-a'; script-src-elem 'nonce-b'"))).toBe('b');
		expect(inlineScriptNonce(policy("default-src 'nonce-a'; script-src 'nonce-b'"))).toBe('b');
		expect(inlineScriptNonce(policy("default-src 'self' 'NONCE-a'"))).toBe('a');
		expect(inlineScriptNonce(policy("default-src 'nonce-a'; script-src 'self'"))).toBeUndefined();
	});

	it('reads a report-only policy when no enforced one names a nonce', () => {
		expect(
			inlineScriptNonce(
				new Headers({ 'content-security-policy-report-only': "script-src 'nonce-r'" }),
			),
		).toBe('r');
	});

	it('has none without a policy or without a nonce source', () => {
		expect(inlineScriptNonce(new Headers())).toBeUndefined();
		expect(inlineScriptNonce(undefined)).toBeUndefined();
		expect(inlineScriptNonce(policy("script-src 'self' 'sha256-xyz'"))).toBeUndefined();
		expect(inlineScriptNonce(policy("script-src 'nonce-'"))).toBeUndefined();
	});

	it('reads each policy of a header that carries several', () => {
		expect(inlineScriptNonce(policy("frame-ancestors 'none', script-src 'nonce-n'"))).toBe('n');
	});
});
