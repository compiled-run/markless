import { extname } from 'pathe';
import { parseSync } from 'rolldown/experimental';

/** One file by path, read by the bundler outside any build; undefined when there is no such file. */
export async function bundledFile(
	file: string,
	kind: 'text' | 'base64',
): Promise<string | undefined> {
	const extension = extname(file);
	if (!extension) throw new Error(`${file} has no file extension, so the bundler cannot hand it over`);
	const { rolldown } = await import('rolldown');
	const build = await rolldown({
		input: file,
		tsconfig: false,
		resolve: { symlinks: false },
		logLevel: 'silent',
		moduleTypes: { [extension]: kind },
	});
	try {
		const { output } = await build.generate({ format: 'esm' });
		if (output[0].facadeModuleId !== file) return undefined;
		return onlyString(output[0].code);
	} catch (error) {
		if (isUnresolved(error)) return undefined;
		throw error;
	} finally {
		await build.close();
	}
}

const isUnresolved = (error: unknown) =>
	((error as { errors?: readonly { code?: string }[] }).errors ?? []).some(
		({ code }) => code === 'UNRESOLVED_ENTRY',
	);

// The bundle of such a file is one variable holding one string.
function onlyString(code: string): string {
	for (const statement of parseSync('file.js', code).program.body) {
		if (statement.type !== 'VariableDeclaration') continue;
		const value = statement.declarations[0]?.init;
		if (value?.type === 'Literal' && typeof value.value === 'string') return value.value;
		if (value?.type === 'TemplateLiteral' && value.expressions.length === 0)
			return value.quasis[0]!.value.cooked!;
	}
	throw new Error('the bundler handed over no string');
}
