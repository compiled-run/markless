import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'pathe';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyPlan } from '../src/upgrade-tsui/apply.ts';
import { TYPESCRIPT_VERSION } from '../src/upgrade-tsui/config-files.ts';
import { readJson } from '../src/upgrade-tsui/json.ts';
import { planUpgrade, toolsOf } from '../src/upgrade-tsui/plan.ts';
import { readProject } from '../src/upgrade-tsui/project-files.ts';
import {
	commitAll,
	createApp,
	git,
	readFiles,
	removeApps,
	upgrade,
	writeFiles,
} from './support/upgrade-app.ts';

const ATTRIBUTES = '*.tsui linguist-language=TSRX -linguist-detectable\n';
const PAGE = 'export default function Page() @{\n\t<p>Hi</p>\n}\n';

afterEach(() => {
	vi.unstubAllEnvs();
	removeApps();
});

/** The app after a run, without the .gitattributes file every run writes. */
async function upgraded(files: Record<string, string>) {
	const root = createApp(files);
	const output = await upgrade(root);
	const { '.gitattributes': attributes, ...after } = readFiles(root);
	expect(attributes).toBe(ATTRIBUTES);
	return { after, output, root };
}

describe('moving files', () => {
	it('moves every page with its type declarations, and git sees renames', async () => {
		const { after, root } = await upgraded({
			'document.tsrx': PAGE,
			'pages/[...slug].tsrx': PAGE,
			'pages/é page.tsrx': PAGE,
			'lib/chart.tsrx': PAGE,
			'lib/chart.tsrx.d.ts': 'export {};\n',
		});
		expect(Object.keys(after)).toEqual([
			'document.tsui',
			'lib/chart.tsui',
			'lib/chart.tsui.d.ts',
			'pages/[...slug].tsui',
			'pages/é page.tsui',
		]);
		const status = git(root, 'status', '--porcelain').trim().split('\n');
		expect(status.filter((line) => line.startsWith('R  '))).toHaveLength(5);
		expect(status.filter((line) => !line.startsWith('R  '))).toEqual(['?? .gitattributes']);
	});

	it('leaves ignored files, node_modules and build output', async () => {
		const files = {
			'.gitignore': '/made/\n',
			'made/a.tsrx': PAGE,
			'node_modules/kit/b.tsrx': PAGE,
			'dist/c.tsrx': PAGE,
			'pages/index.tsrx': PAGE,
		};
		const inGit = createApp({ ...files, '.gitignore': '/made/\nnode_modules\ndist\n' });
		const without = createApp(files, { git: false });
		for (const root of [inGit, without]) {
			await upgrade(root);
			expect(
				Object.keys(readFiles(root)).filter((path) => /\.ts(?:rx|ui)$/.test(path)),
			).toEqual([
				'dist/c.tsrx',
				'made/a.tsrx',
				'node_modules/kit/b.tsrx',
				'pages/index.tsui',
			]);
		}
	});

	it('leaves build output git does not ignore, unless it is tracked', async () => {
		const root = createApp({ 'pages/a.tsrx': PAGE, 'dist/kept.tsrx': PAGE });
		const built = { '.output/public/page.js': "const page = 'pages/a.tsrx';\n" };
		writeFiles(root, built);
		const output = await upgrade(root, '--allow-dirty');
		expect(readFiles(root)).toEqual({
			'.gitattributes': ATTRIBUTES,
			...built,
			'dist/kept.tsui': PAGE,
			'pages/a.tsui': PAGE,
		});
		expect(output).not.toContain('.output');
	});

	it('upgrades one folder of a repository and keeps the rest', async () => {
		const root = createApp({ 'app/index.tsrx': PAGE, 'other/index.tsrx': PAGE });
		await upgrade(root, 'app');
		expect(Object.keys(readFiles(root))).toEqual([
			'app/.gitattributes',
			'app/index.tsui',
			'other/index.tsrx',
		]);
		expect(git(root, 'status', '--porcelain')).toContain('R  app/index.tsrx -> app/index.tsui');
	});
});

it('leaves a skipped folder alone', async () => {
	const other = {
		'other/a.tsrx': PAGE,
		'other/main.ts': "import './a.tsrx';\n",
		'other/package.json': '{ "devDependencies": { "@tsrx/oxc": "0.25.0" } }',
	};
	const root = createApp({ 'index.tsrx': PAGE, ...other });
	await upgrade(root, '--skip', 'other');
	expect(readFiles(root)).toEqual({ '.gitattributes': ATTRIBUTES, 'index.tsui': PAGE, ...other });
	await expect(upgrade(root, '--skip', 'gone')).rejects.toThrow('no folder gone/');
});

describe('fixing what names a file', () => {
	it('fixes imports and exports in every kind of module', async () => {
		const modules = (ending: string) => ({
			[`a${ending}`]: `import { b } from './lib/b${ending}';\n${PAGE}`,
			[`lib/b${ending}`]: `export const b = 1;\nexport type B = number;\n`,
			'index.ts': [
				`import A, { type B } from './a${ending}';`,
				`export * from "./lib/b${ending}";`,
				`export { b } from './lib/b${ending}';`,
				`import raw from './a${ending}?raw';`,
				`export type C = import('./lib/b${ending}').B;`,
				`export const load = () => import('./a${ending}');`,
				`export const again = () => import(\`./a${ending}\`);`,
				`export { A, B, raw };`,
				'',
			].join('\n'),
			'react.tsx': `import A from './a${ending}';\nexport const x = <A />;\n`,
			'old.cjs': `module.exports = require('./lib/b${ending}');\n`,
			'plain.js': `export { b } from './lib/b${ending}';\n`,
			'pages.d.ts': `declare module '*${ending}' {\n\tconst page: unknown;\n\texport default page;\n}\n`,
		});
		const { after } = await upgraded(modules('.tsrx'));
		expect(after).toEqual(
			Object.fromEntries(
				Object.entries(modules('.tsui')).toSorted(([l], [r]) => (l < r ? -1 : 1)),
			),
		);
	});

	it('fixes import.meta.glob, new URL and test mocks', async () => {
		const main = (end: string) =>
			[
				`export const pages = import.meta.glob(['/pages/**/*.${end}', '!./pages/draft.${end}', './pages/*.{ts,${end}}'], { eager: true });`,
				`export const all = import.meta.glob<{ default: unknown }>('./pages/*.${end}');`,
				`export const url = new URL('./pages/index.${end}', import.meta.url);`,
				`vi.mock('./pages/index.${end}', () => ({}));`,
				'',
			].join('\n');
		const { after, output } = await upgraded({
			'main.ts': main('tsrx'),
			'pages/index.tsrx': PAGE,
		});
		expect(after['main.ts']).toBe(main('tsui'));
		expect(output).not.toContain('main.ts:');
	});

	it('follows tsconfig paths, package imports, workspace packages and the Vite root', async () => {
		const main = (end: string) =>
			[`@/card.${end}`, `#card.${end}`, `@app/kit/button.${end}`, `/src/card.${end}`]
				.map((path) => `import '${path}';\n`)
				.join('');
		const kit = (end: string) => ({
			name: '@app/kit',
			exports: { [`./button.${end}`]: `./src/button.${end}`, './*': './src/*' },
		});
		const app = (end: string) => ({ imports: { [`#card.${end}`]: `./src/card.${end}` } });
		const { after } = await upgraded({
			'web/package.json': JSON.stringify(app('tsrx')),
			'web/tsconfig.json': '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
			'web/src/main.ts': main('tsrx'),
			'web/src/card.tsrx': PAGE,
			'kit/package.json': JSON.stringify(kit('tsrx')),
			'kit/src/button.tsrx': PAGE,
		});
		expect(after['web/src/main.ts']).toBe(main('tsui'));
		expect(after['web/package.json']).toBe(JSON.stringify(app('tsui')));
		expect(after['kit/package.json']).toBe(JSON.stringify(kit('tsui')));
	});

	it('fixes the code of an MDX page and lists its prose', async () => {
		const page = (end: string, prose = 'tsrx') =>
			[
				'---\ntitle: 😀 é\n---\n',
				`import Card from '../card.${end}';`,
				`export const load = () => import('../card.${end}');\n`,
				`# 😀 The .${prose} file\n`,
				`<Card file="card.${prose}" load={[\n\t() => import('../card.${end}'),\n]} />\n`,
				`Text {import('../card.${end}')} and \`card.${prose}\`.\n`,
			].join('\n');
		const { after, output } = await upgraded({
			'pages/a.mdx': page('tsrx'),
			'card.tsrx': PAGE,
		});
		expect(after['pages/a.mdx']).toBe(page('tsui', 'tsrx'));
		expect(output).toContain('  pages/a.mdx:8, 10, 14\n');
	});

	it('renames the parser and linter packages where code imports them', async () => {
		const { after } = await upgraded({
			'a.ts': "import { parse } from '@tsrx/yuku';\nimport '@tsrx/oxc/format';\nimport '@tsrx/yuku/yuku-tsrx.wasm';\n",
			'b.tsrx': PAGE,
		});
		expect(after['a.ts']).toBe(
			"import { parse } from '@markless/yuku';\nimport '@markless/oxc/format';\nimport '@markless/yuku/yuku-tsui.wasm';\n",
		);
	});
});

describe('config files', () => {
	const upgradedFile = async (path: string, text: string) =>
		(await upgraded({ [path]: text, 'a.tsrx': PAGE })).after[path];

	it('changes tsconfig and keeps its comments and layout', async () => {
		const before = `{
	// Types of .ts files.
	"contentMappers": [{ "package": "@tsrx/content-mapper", "extensions": [".tsrx"] }],
	/* Editor. */
	"tsrx": {
		"compiler": "@markless/compiler/editor"
	},
	"compilerOptions": { "strict": true }, // Keep.
	"include": ["document.tsrx", "src/**/*.{ts,tsrx}", "pages"],
}
`;
		expect(await upgradedFile('tsconfig.json', before)).toBe(`{
	// Types of .ts files.
	"contentMappers": [{ "package": "@markless/compiler", "extensions": [".tsui"] }],
	/* Editor. */
	"compilerOptions": { "strict": true }, // Keep.
	"include": ["document.tsui", "src/**/*.{ts,tsui}", "pages"],
}
`);
	});

	it('drops mapper options and a last block', async () => {
		const before = `{
	"contentMappers": [
		{
			"package": "@tsrx/content-mapper",
			"extensions": [".tsrx"],
			"options": { "compiler": "@markless/compiler/editor-strict" }
		}
	],
	"include": ["pages"],
	"tsrx": { "compiler": "@markless/compiler/editor" }
}
`;
		expect(await upgradedFile('tsconfig.check.json', before)).toBe(`{
	"contentMappers": [
		{
			"package": "@markless/compiler",
			"extensions": [".tsui"]
		}
	],
	"include": ["pages"]
}
`);
	});

	it('changes an entry that already reads files through the compiler, and leaves other mappers', async () => {
		const mappers = (end: string) => `{
	"contentMappers": [
		{ "package": "@markless/compiler", "extensions": [".${end}"] },
		{ "package": "other-mapper", "extensions": [".vue"] }
	]
}
`;
		expect(await upgradedFile('tsconfig.json', mappers('tsrx'))).toBe(mappers('tsui'));
	});

	it('changes lint and format settings', async () => {
		const vite = (end: string) => `import { resolve } from 'node:path';
export default defineConfig({
	// Pages.
	lint: { overrides: [{ files: ['**/*.${end}'], rules: {} }] },
	fmt: { ignorePatterns: ['old/*.${end}', 'dist'] },
	build: { rollupOptions: { input: 'a.${end}' } },
	other: resolve('a.tsrx'),
});
`;
		const { after, output } = await upgraded({
			'a.tsrx': PAGE,
			'vite.config.ts': vite('tsrx'),
			'.oxlintrc.json':
				'{ "ignorePatterns": ["*.tsrx"], /* a */ "overrides": [{ "files": ["b/*.tsrx"] }] }',
			'.prettierignore': '# *.tsrx\n*.tsrx\n',
			'.editorconfig': '[*.{ts,tsrx}]\nindent_style = tab\n',
		});
		expect(after['vite.config.ts']).toBe(vite('tsui'));
		expect(after['.oxlintrc.json']).toBe(
			'{ "ignorePatterns": ["*.tsui"], /* a */ "overrides": [{ "files": ["b/*.tsui"] }] }',
		);
		expect(after['.prettierignore']).toBe('# *.tsrx\n*.tsui\n');
		expect(after['.editorconfig']).toBe('[*.{ts,tsui}]\nindent_style = tab\n');
		expect(output).toContain("  vite.config.ts:7  other: resolve('a.tsrx'),\n");
	});

	it("lets the formatter read the pages, and drops the starter's reason not to", async () => {
		const config = (comment: string, ignored: string, end: string) => `export default {
	lint: { ignorePatterns: ['**/*.${end}'] },
	fmt: {
${comment}
		ignorePatterns: [${ignored}],
	},
};
`;
		const reason =
			'pnpm rewrites pnpm-workspace.yaml in its own layout whenever it records a setting.';
		const mine = '\t\t// Mine.';
		const { after, output } = await upgraded({
			'a.tsrx': PAGE,
			'vite.config.ts': config(
				`\t\t// oxfmt 0.68 ends each page's template with \`;\`, which the Markless docs do not write,\n\t\t// and ${reason}`,
				"'**/*.tsrx', 'pnpm-workspace.yaml'",
				'tsrx',
			),
			'last/vite.config.ts': config(mine, "'dist', '**/*.tsrx'", 'tsrx'),
			'only/vite.config.ts': config(mine, "'**/*.tsrx',", 'tsrx'),
		});
		expect(after['vite.config.ts']).toBe(
			config(`\t\t// ${reason}`, "'pnpm-workspace.yaml'", 'tsui'),
		);
		expect(after['last/vite.config.ts']).toBe(config(mine, "'dist'", 'tsui'));
		expect(after['only/vite.config.ts']).toBe(config(mine, '', 'tsui'));
		expect(output).toContain('Run it once');
	});

	it('changes VS Code and Zed settings', async () => {
		const settings = (name: string, scope: string) => `{
	// Pages.
	"oxc.path.oxlint": "node_modules/@${scope}/oxc/bin/oxlint",
	"${name}.autoClosingTags.enabled": true,
	"emmet.includeLanguages": { "${name}": "html" },
	"files.associations": { "*.${name}": "${name}" },
	"[${name}]": { "editor.tabSize": 4 },
}
`;
		const { after } = await upgraded({
			'a.tsrx': PAGE,
			'.vscode/settings.json': settings('tsrx', 'tsrx'),
			'.vscode/extensions.json':
				'{\n\t"recommendations": ["TSRX.tsrx-vscode-plugin", "a.b"]\n}\n',
			'web/.vscode/extensions.json':
				'{ "recommendations": ["compiled.tsui", "TSRX.tsrx-vscode-plugin"] }\n',
			'.zed/settings.json': '{ "file_types": { "TSX": ["tsrx", "**/*.tsrx"] } }\n',
		});
		expect(after['.vscode/settings.json']).toBe(settings('tsui', 'markless'));
		expect(after['.vscode/extensions.json']).toBe(
			'{\n\t"recommendations": ["compiled.tsui", "a.b"]\n}\n',
		);
		expect(after['web/.vscode/extensions.json']).toBe(
			'{ "recommendations": ["compiled.tsui"] }\n',
		);
		expect(after['.zed/settings.json']).toBe(
			'{ "file_types": { "TSX": ["tsui", "**/*.tsui"] } }\n',
		);
	});

	it('changes package.json and pnpm-workspace.yaml, in order', async () => {
		const { after, output } = await upgraded({
			'a.tsrx': PAGE,
			'package.json': `{
	"dependencies": {
		"@tsrx/yuku": "^0.9.0"
	},
	"devDependencies": {
		"@markless/compiler": "0.26.0",
		"@playwright/test": "1.0.0",
		"@tsrx/content-mapper": "0.1.2",
		"@tsrx/oxc": "0.25.0",
		"typescript": "7.1.2"
	},
	"overrides": {
		"oxlint": "npm:@tsrx/oxc@0.25.0"
	}
}
`,
			'pnpm-workspace.yaml':
				"# Linters.\noverrides:\n  oxfmt: npm:@tsrx/oxc@0.25.0 # why\ncatalog:\n  '@tsrx/content-mapper': 0.1.2\n  '@tsrx/yuku': 0.9.0\n",
		});
		expect(after['package.json']).toBe(`{
	"dependencies": {
		"@markless/yuku": "^0.11.0"
	},
	"devDependencies": {
		"@markless/compiler": "0.26.0",
		"@markless/oxc": "0.27.0",
		"@playwright/test": "1.0.0",
		"typescript": "7.1.2"
	},
	"overrides": {
		"oxlint": "npm:@markless/oxc@0.27.0"
	}
}
`);
		expect(after['pnpm-workspace.yaml']).toBe(
			"# Linters.\noverrides:\n  oxfmt: npm:@markless/oxc@0.27.0 # why\ncatalog:\n  '@markless/yuku': 0.11.0\n",
		);
		expect(output).toContain('install your packages again');
	});

	it('puts the compiler and TypeScript 7.1 in the place of the TypeScript 5 plugin', async () => {
		const { after, output } = await upgraded({
			'a.tsrx': PAGE,
			'package.json': `{
	"scripts": {
		"check": "vp check && markless-tsc --noEmit"
	},
	"dependencies": {
		"@markless/core": "^0.27.0"
	},
	"devDependencies": {
		"@markless/typescript-plugin": "^0.26.0",
		"typescript": "^5.9.3"
	},
	"overrides": {
		"@markless/typescript-plugin": "0.26.0",
		"vite": "$vite"
	}
}
`,
			'tsconfig.json': `{
	"tsrx": {
		"compiler": "@markless/typescript-plugin/volar"
	},
	"compilerOptions": {
		"strict": true,
		"plugins": [
			{ "name": "@markless/typescript-plugin", "partHints": false },
			{ "name": "@markless/router/typescript-plugin" }
		]
	},
	"include": ["pages"]
}
`,
			'other/tsconfig.json':
				'{ "compilerOptions": { "plugins": [{ "name": "@markless/typescript-plugin" }, { "name": "next" }] } }\n',
		});
		expect(after['package.json']).toBe(`{
	"scripts": {
		"check": "vp check && tsc --runExternalCode --noEmit"
	},
	"dependencies": {
		"@markless/core": "^0.27.0"
	},
	"devDependencies": {
		"@markless/compiler": "^0.27.0",
		"typescript": "^${TYPESCRIPT_VERSION}"
	},
	"overrides": {
		"vite": "$vite"
	}
}
`);
		expect(after['tsconfig.json']).toBe(`{
	"contentMappers": [{ "package": "@markless/compiler", "extensions": [".tsui"] }],
	"compilerOptions": {
		"strict": true
	},
	"include": ["pages"]
}
`);
		expect(readJson(after['other/tsconfig.json']!)).toEqual({
			contentMappers: [{ package: '@markless/compiler', extensions: ['.tsui'] }],
			compilerOptions: { plugins: [{ name: 'next' }] },
		});
		expect(output).not.toContain('need your hand');
	});

	it('gives an app the TypeScript a new app gets', () => {
		const template = new URL('../templates/formats/node/package.json', import.meta.url);
		expect(readJson(readFileSync(template, 'utf8'))).toMatchObject({
			devDependencies: { typescript: TYPESCRIPT_VERSION },
		});
	});

	it('changes the linter in a script that does more than set it up', async () => {
		const setUp = (name: string) =>
			`node -e "import('${name}/compat').then((oxc) => oxc.setupCompatibility())" && npm run generate`;
		const manifest = (name: string) =>
			`${JSON.stringify({ scripts: { postinstall: setUp(name) } }, null, '\t')}\n`;
		expect(await upgradedFile('package.json', manifest('@tsrx/oxc'))).toBe(
			manifest('@markless/oxc'),
		);
	});

	it('says when the type checker needs @markless/compiler as a dependency', async () => {
		const { output } = await upgraded({
			'a.tsrx': PAGE,
			'package.json': '{ "devDependencies": { "@tsrx/content-mapper": "0.1.2" } }',
		});
		expect(output).toContain(
			'Packages that need @markless/compiler as a dependency now, for type checking (1 file)\n  package.json:1  ',
		);
	});

	it('adds one .gitattributes line to what is there', async () => {
		const root = createApp({
			'a.tsrx': PAGE,
			'.gitattributes': '*.tsrx text eol=lf\n*.png binary',
		});
		await upgrade(root);
		expect(readFiles(root)['.gitattributes']).toBe(
			`*.tsui text eol=lf\n*.png binary\n${ATTRIBUTES}`,
		);
	});
});

it('lists what it cannot decide and changes none of it', async () => {
	const files = {
		'a.ts': [
			"import './gone.tsrx';",
			'export const load = (name: string) => import(`./pages/${name}.tsrx`);',
			"export const path = 'pages/index.tsrx';",
			"export const isPage = (file: string) => file.endsWith('.tsrx') || /\\.(?:tsx|tsrx)$/.test(file);",
			'// Reads index.tsrx.',
			'',
		].join('\n'),
		'README.md': '# App\n\nEdit `pages/index.tsrx`.\n',
		'scripts/doctor.mjs':
			'const fix = \'add "tsrx": { "compiler": "@markless/typescript-plugin/volar" }\';\n',
		'scripts/lint.sh': 'npx @tsrx/oxc lint "pages/**/*.{ts,tsrx}"\n',
		'scripts/trim-css.mjs':
			"import { globSync } from 'node:fs';\nconst pages = globSync(['pages/**/*.tsrx']);\n",
	};
	const { after, output } = await upgraded({ ...files, 'pages/index.tsrx': PAGE });
	expect(after).toMatchObject(files);
	expect(output.slice(output.indexOf('These still name')))
		.toBe(`These still name .tsrx, @tsrx or a package that is gone, and need your hand. A script that
writes or looks for .tsrx files can fail without an error: one that removes unused CSS
finds no pages, and takes out styles your pages use.

Paths to a .tsrx file that is not in the project (1 file)
  a.ts:1  import './gone.tsrx';

Paths put together at run time (1 file)
  a.ts:2  export const load = (name: string) => import(\`./pages/\${name}.tsrx\`);

Strings that match the name of a renamed file (1 file)
  a.ts:3  export const path = 'pages/index.tsrx';

Other strings in code (3 files)
  a.ts:4  export const isPage = (file: string) => file.endsWith('.tsrx') || /\\.(?:tsx|tsrx)$/.test(file);
  scripts/doctor.mjs:1  const fix = 'add "tsrx": { "compiler": "@markless/typescript-plugin/volar" }';
  scripts/trim-css.mjs:2  const pages = globSync(['pages/**/*.tsrx']);

Scripts, styles, workflows and settings (1 file)
  scripts/lint.sh:1  npx @tsrx/oxc lint "pages/**/*.{ts,tsrx}"

Only words, which nothing runs:

Documents (1 file)
  README.md:3

Comments (1 file)
  a.ts:5

The renames are staged. Commit them first and the other changes after, and git keeps each file's history.
`);
});

it('lists every line of a text that names old files more than once', async () => {
	const { output } = await upgraded({
		'pages/index.tsrx': PAGE,
		'scripts/import.mjs': [
			'const page = (body) => `',
			"import A from './a.tsrx';",
			"import B from './b.tsrx';",
			'${body}`;',
			'const plain = `',
			"import C from './c.tsrx';",
			"import D from './d.tsrx';",
			'`;',
			'/* Writes e.tsrx',
			'   and f.tsrx. */',
			'',
		].join('\n'),
	});
	for (const [line, name] of [
		[2, 'A'],
		[3, 'B'],
		[6, 'C'],
		[7, 'D'],
	])
		expect(output).toContain(
			`  scripts/import.mjs:${line}  import ${name} from './${String(name).toLowerCase()}.tsrx';\n`,
		);
	expect(output).toContain('  scripts/import.mjs:9, 10\n');
});

describe('planning first', () => {
	const app = {
		'package.json':
			'{ "devDependencies": { "@markless/compiler": "1.0.0", "@tsrx/oxc": "0.25.0" } }\n',
		'main.ts': "import './pages/index.tsrx';\n",
		'pages/index.tsrx': `import '../side.tsrx';\n${PAGE}`,
		'side.tsrx': PAGE,
	};

	it('shows the plan with --dry and changes nothing', async () => {
		const root = createApp(app);
		const output = await upgrade(root, '--dry');
		expect(output).toContain('  side.tsrx -> side.tsui\n');
		expect(output).toContain(
			"  main.ts\n    1 - import './pages/index.tsrx';\n    1 + import './pages/index.tsui';\n",
		);
		expect(readFiles(root)).toEqual(app);
		expect(git(root, 'status', '--porcelain')).toBe('');
	});

	it('changes nothing in a second run', async () => {
		const root = createApp(app);
		await upgrade(root);
		commitAll(root, 'after');
		const once = readFiles(root);
		expect(await upgrade(root)).toContain('Nothing to change');
		expect(readFiles(root)).toEqual(once);
		expect(git(root, 'status', '--porcelain')).toBe('');
	});

	it('works on its own folder when a git hook points git at another repository', async () => {
		const other = createApp({ 'other.tsrx': PAGE });
		const index = join(other, '.git/index');
		const state = () => ({
			index: readFileSync(index, 'base64'),
			config: readFileSync(join(other, '.git/config'), 'utf8'),
			refs: git(other, 'show-ref', '--head'),
		});
		const before = state();
		vi.stubEnv('GIT_DIR', join(other, '.git'));
		vi.stubEnv('GIT_INDEX_FILE', index);
		vi.stubEnv('GIT_WORK_TREE', other);
		const root = createApp(app);
		await upgrade(root);
		expect(git(root, 'status', '--porcelain')).toContain('R  side.tsrx -> side.tsui');
		const outside = createApp(app, { git: false });
		await upgrade(outside);
		expect(readFiles(outside)['main.ts']).toContain('./pages/index.tsui');
		vi.unstubAllEnvs();
		expect(state()).toEqual(before);
		expect(git(other, 'status', '--porcelain')).toBe('');
		expect(readFiles(other)).toEqual({ 'other.tsrx': PAGE });
	});

	it('says to install first when the project has no parser', async () => {
		const root = createApp(app, { installed: false });
		await expect(upgrade(root)).rejects.toThrow('Run npm install first.');
		expect(readFiles(root)).toEqual(app);
	});

	it('says to update a Markless whose parser is too old', async () => {
		const files = {
			...app,
			'.gitignore': 'node_modules\n',
			'node_modules/@tsrx/yuku/package.json': '{ "main": "index.js" }',
			'node_modules/@tsrx/yuku/index.js': 'exports.parse = () => {};\n',
		};
		const root = createApp(files, { installed: false });
		await expect(upgrade(root)).rejects.toThrow('Update your Markless packages first.');
		expect(readFiles(root)['main.ts']).toBe(app['main.ts']);
	});

	it('says to update a Markless that cannot read .tsui files', async () => {
		const withMarkless = (version: string) =>
			createApp({
				...app,
				'.gitignore': 'node_modules\n',
				'node_modules/@markless/core/package.json': `{ "version": "${version}" }`,
			});
		const old = withMarkless('0.26.0');
		for (const args of [['--dry'], []]) {
			const output = await upgrade(old, ...args);
			expect(output).toContain('Update Markless first: 0.26.0 is installed');
			expect(output).not.toContain('Next: install');
		}
		const output = await upgrade(withMarkless('0.27.0'));
		expect(output).not.toContain('Update Markless first');
		expect(output).toContain('Next: install');
	});

	it('says to format the pages where the formatter starts reading them', async () => {
		const hint = 'Run it once, with vp fmt';
		const root = createApp(app);
		expect(await upgrade(root)).toContain(hint);
		commitAll(root, 'after');
		expect(await upgrade(root)).not.toContain(hint);
		expect(await upgrade(createApp({ 'a.tsrx': PAGE }))).not.toContain(hint);
	});

	it('refuses uncommitted changes unless told otherwise', async () => {
		const root = createApp(app);
		writeFiles(root, { 'new.ts': "import './side.tsrx';\n" });
		await expect(upgrade(root)).rejects.toThrow('1 uncommitted change');
		expect(readFiles(root)).toEqual({ ...app, 'new.ts': "import './side.tsrx';\n" });
		await upgrade(root, '--allow-dirty');
		expect(readFiles(root)['new.ts']).toBe("import './side.tsui';\n");
	});

	it.each([
		[
			'a file that is already there',
			{ 'side.tsui': PAGE },
			'side.tsrx cannot become side.tsui',
		],
		[
			'a config that does not parse',
			{ 'tsconfig.json': '{ "tsrx": ' },
			'tsconfig.json is not valid JSON',
		],
	])('stops before the first change at %s', async (_, extra, message) => {
		const root = createApp({ ...app, ...extra });
		await expect(upgrade(root)).rejects.toThrow(message);
		expect(readFiles(root)).toEqual(
			Object.fromEntries(
				Object.entries({ ...app, ...extra }).toSorted(([l], [r]) => (l < r ? -1 : 1)),
			),
		);
	});
});

describe('a run that is stopped halfway', () => {
	const app = {
		'main.ts': "import './pages/index.tsrx';\n",
		'pages/index.tsrx': PAGE,
		'side.tsrx': PAGE,
	};
	const stoppedUpgrade = fileURLToPath(new URL('./support/stopped-upgrade.ts', import.meta.url));

	const steps = [
		'move pages/index.tsrx',
		'move side.tsrx',
		'write main.ts',
		'write .gitattributes',
		'index',
		'done',
	];

	it.each(steps.flatMap((step) => [true, false].map((inGit) => ({ step, inGit }))))(
		'at "$step" is put back and done again by the next run (git: $inGit)',
		async ({ step, inGit }) => {
			const expected = createApp(app, { git: inGit });
			await upgrade(expected);
			const root = createApp(app, { git: inGit });
			const child = spawnSync(process.execPath, [stoppedUpgrade, root, step], {
				encoding: 'utf8',
			});
			expect(child.signal, child.stderr).toBe('SIGKILL');
			await expect(upgrade(root, '--dry')).rejects.toThrow('stopped halfway');
			// The last step finds a finished run in git, which it keeps.
			const output = await upgrade(root, '--allow-dirty');
			expect(output).toContain(
				inGit && step === 'done'
					? 'Everything it had to do is done'
					: 'Your files are back',
			);
			expect(readFiles(root)).toEqual(readFiles(expected));
			if (inGit)
				expect(git(root, 'status', '--porcelain')).toBe(
					git(expected, 'status', '--porcelain'),
				);
		},
	);

	it('is put back at once when a write fails', async () => {
		const root = createApp(app);
		const project = readProject(root);
		const plan = planUpgrade(project, await toolsOf(root, project));
		expect(() =>
			applyPlan(root, project.git, plan, (step) => {
				if (step === 'index') throw new Error('disk full');
			}),
		).toThrow('disk full');
		expect(readFiles(root)).toEqual(app);
		expect(git(root, 'status', '--porcelain')).toBe('');
		expect(existsSync(join(root, '.git/markless-upgrade.json'))).toBe(false);
	});
});
