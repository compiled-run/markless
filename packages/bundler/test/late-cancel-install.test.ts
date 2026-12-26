import { expect, test } from 'vitest';
import { emitResumeModule } from '../src/source-module.ts';

const resume = (blockCancels?: ReadonlyArray<string>) =>
	emitResumeModule({ payloadId: '/payload', resolverId: '/resolver', blockCancels, symbols: [], symbolRoutes: [] });

test('only a resume module whose analysis found a cancel in a block names the part that runs it in time', () => {
	expect(resume(['keydown', 'submit'])).toContain('hearLateCancels(["keydown","submit"]);');
	expect(resume()).not.toContain('late-cancel');
});
