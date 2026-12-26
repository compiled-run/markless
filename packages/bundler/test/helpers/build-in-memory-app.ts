// Builds the in-memory app in a process of its own and prints its code and the files the host was asked for.
import { join } from 'pathe';
import { createBuilder } from 'vite';
import { appInMemory, root } from './in-memory-app.ts';

const { asked, config } = appInMemory();
const builder = await createBuilder({
	...config,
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
	JSON.stringify({ asked: [...asked], code: files.map((file) => file.code ?? '').join('\n') }),
);
