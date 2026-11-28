import { expect, test } from 'vitest';
import { transformTsrxModule } from '../src/transform.ts';

test('used storage forces the generated resume module onto the full handoff', async () => {
	const result = await transformTsrxModule({
		filename: '/workspace/app/src/App.tsrx',
		source: `
import { state, storage } from '@markless/core';
export const theme = storage('theme-mode', 'light');
export function App() @{
	let count = state(0);
	<main data-theme={theme}>
		<button onClick={() => count++}>Add</button>
		<output>{count}</output>
	</main>
}
`,
		environment: 'client',
	});
	const resumeSource = result.virtualModules.find((module) => module.type === 'resume')?.source;

	expect(resumeSource).toContain("import('@markless/core/web/resume')");
	expect(resumeSource).toContain('marklessFullResumeHandoff');
	expect(resumeSource).not.toContain('marklessResumeSpecializedScalarEvent');
});

const STORAGE_PLANE = '@markless/web/fns/storage-plane';
const counter = (cell: string) => `
import { state, storage } from '@markless/core';
export function App() @{
	let count = state(0);
	let theme = ${cell};
	<main data-theme={theme}>
		<button onClick={() => count++}>Add</button>
		<output>{count}</output>
	</main>
}
`;

test('only a module that reaches a storage() cell names the storage plane', async () => {
	const transform = (source: string) =>
		transformTsrxModule({ filename: '/workspace/app/src/App.tsrx', source, environment: 'client' });
	const using = await transform(counter("storage('theme', 'light')"));
	expect(using.code).toContain(STORAGE_PLANE);
	expect(using.virtualModules.find((module) => module.type === 'resume')?.source).toContain(STORAGE_PLANE);

	const free = await transform(counter("state('light')"));
	expect(free.code).not.toContain(STORAGE_PLANE);
	for (const module of free.virtualModules) expect(module.source).not.toContain('storage-plane');
});
