import { expect, test } from 'vitest';
import { configuredModel } from '../../server/agent/configured-model.ts';

test('with no DISPATCH_MODEL set the app runs the stand-in model', () => {
	expect(process.env.DISPATCH_MODEL).toBeUndefined();
	expect(configuredModel().name).toBe('stand-in');
});
