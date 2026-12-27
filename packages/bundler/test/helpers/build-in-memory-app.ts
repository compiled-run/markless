// Builds the in-memory app in a process of its own and prints its code, the files the host was asked for and the app's modules.
import { join } from 'pathe';
import { createBuilder } from 'vite';
import { appInMemory, root } from './in-memory-app.ts';

const { asked, read, config } = appInMemory();
const modules: string[] = [];
const builder = await createBuilder({
	...config,
	plugins: [
		...config.plugins,
		{
			name: 'list-app-modules',
			buildEnd() {
				for (const id of this.getModuleIds())
					if (id.startsWith(`${root}/`)) modules.push(id.slice(root.length + 1));
			},
		},
	],
	build: {
		write: false,
		minify: false,
		rolldownOptions: { input: join(root, 'src/main.ts') },
	},
});
const output = await builder.build(builder.environments.client!);
const { output: files } = (Array.isArray(output) ? output[0] : output) as {
	output: ReadonlyArray<{ readonly code?: string }>;
};
console.log(
	JSON.stringify({
		asked: [...asked],
		read: [...read],
		modules: modules.sort(),
		code: files.map((file) => file.code ?? '').join('\n'),
	}),
);
