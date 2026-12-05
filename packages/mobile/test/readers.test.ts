import { readFileSync } from 'node:fs';
import type { NativeViewPayload } from '@markless/serializer';
import { describe, expect, it } from 'vitest';
import { nativeConformance } from '../src/index.ts';
import { withoutReaders } from './conformance-build.ts';

// A list whose rows' width is a style slot read only while `open` holds: off, the slot is one value; on, one per row.
// The hosts' tests read the same payload.
const payload = JSON.parse(
	readFileSync(new URL('../conformance/readers/row-slot-case.json', import.meta.url), 'utf8'),
) as NativeViewPayload;

describe('reading again only the readers of written cells', () => {
	it("a row's slot behind a style case journals, in payload order, what reading everything again does as the case turns on and off", () => {
		const actions = [
			{ event: 'activate', host: 'h0' },
			{ event: 'activate', host: 'h0' },
			{ event: 'activate', host: 'h0' },
		] as const;
		const readersOnly = nativeConformance(payload, actions);
		expect(readersOnly.steps.map((step) => step.journal)).toEqual(
			nativeConformance(withoutReaders(payload), actions).steps.map((step) => step.journal),
		);
		expect(readersOnly.steps[0]!.journal).toContainEqual({ op: 'slot', slot: 'w@a', value: 10 });
	});
});
