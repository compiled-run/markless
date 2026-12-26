import { expect, test } from 'vitest';
import { emitResumeModule } from '../src/source-module.ts';

const resume = (updateMoments?: boolean) =>
	emitResumeModule({ payloadId: '/payload', resolverId: '/resolver', updateMoments, symbols: [], symbolRoutes: [] });

test('only a resume module whose analysis shows update moments installs them after it resumes', () => {
	const install = "import('@markless/web/fns/update-moments')";
	expect(resume(true)).toContain(install);
	expect(resume(true)).toContain("import('@markless/web/fns/update-moments-exit')");
	for (const page of [resume(false), resume()]) {
		expect(page).not.toContain(install);
		expect(page).not.toContain('update-moments-exit');
	}
});
