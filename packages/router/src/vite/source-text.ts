import type { PluginContext } from 'rolldown';

interface DevEnvironment {
	readonly mode: string;
	readonly pluginContainer: {
		load(id: string): Promise<string | { readonly code?: string } | null | undefined>;
	};
}

/** A file's own text as Vite loads it: its `?raw` module's default export. */
export async function sourceText(context: PluginContext, file: string): Promise<string> {
	const id = `${file}?raw`;
	const { environment } = context as { environment?: DevEnvironment };
	// A dev server's `this.load` waits for the module's transform, which can be waiting for this read.
	const loaded =
		environment?.mode === 'dev'
			? await environment.pluginContainer.load(id)
			: await context.load({ id });
	const code = typeof loaded === 'string' ? loaded : loaded?.code;
	const [statement] = code ? context.parse(code).body : [];
	if (
		statement?.type === 'ExportDefaultDeclaration' &&
		statement.declaration.type === 'Literal' &&
		typeof statement.declaration.value === 'string'
	)
		return statement.declaration.value;
	throw new Error(`Markless Router: Vite did not hand over the text of ${file}.`);
}
