import { expect, test } from 'vitest';
import { createProjectGraph } from '../../packages/analyzer/test-support/project-graph.ts';
import { moduleMocks } from './shared-worker-mocks.ts';

test('a file that replaces a module is found, and spies, other names and other packages are not', async () => {
	const files = {
		'a/mocks.test.ts': "import { vi } from 'vitest';\nvi.mock('./x.ts');\nvi.resetModules();\nvi.mock('./y.ts');\n",
		'a/renamed.test.ts': "import { vi as spies } from 'vitest';\nspies.doMock('./x.ts');\n",
		'a/spies.test.ts': "import { vi } from 'vitest';\nvi.spyOn(console, 'log');\nconst text = \"vi.mock('./x.ts')\";\n",
		'a/own.test.ts': "const vi = { mock() {} };\nvi.mock();\n",
		'a/other.test.ts': "import { vi } from './vi.ts';\nvi.mock();\n",
	};
	const graph = await createProjectGraph({
		files: new Map(Object.entries(files)),
		tracked: new Set(Object.keys(files)),
		packages: [],
	});
	expect(Object.fromEntries(moduleMocks(graph, Object.keys(files)))).toEqual({
		'a/mocks.test.ts': ['vi.mock', 'vi.resetModules'],
		'a/renamed.test.ts': ['vi.doMock'],
	});
});
