import type { AnalyzedModule } from '@markless/compiler';

type Ast = { readonly type: string; readonly start: number; readonly end: number } & Record<
	string,
	unknown
>;
type Binding = NonNullable<ReturnType<AnalyzedModule['bindingOf']>>;

/** The name the module the build runs gives the function a call names. */
export const BUILD_CALL_EXPORT = '__marklessBuildCall';

/**
 * The module the build runs for a call to a function of the same module, the way handlers are moved into their own
 * modules: the function, the imports and constants it names, and nothing else of its module.
 */
export function localFunctionModule(
	module: AnalyzedModule,
	source: string,
	local: { readonly name: string; readonly offset: number },
): { readonly source: string } | { readonly refusal: string } {
	const statements = (module.program as unknown as { body: Ast[] }).body;
	const first = statements.find((statement) => encloses(statement, local.offset));
	if (!first) return { refusal: `${local.name} is not declared at the top level` };
	const included = new Set([first]);
	const imports = new Map<number, string>();
	const pending = [first];
	for (let statement = pending.pop(); statement; statement = pending.pop()) {
		for (const binding of topLevelBindingsNamedIn(module, statement)) {
			if (binding.import) {
				if (!binding.import.typeOnly) imports.set(binding.id, importLine(binding));
				continue;
			}
			const declaring = statements.find((candidate) =>
				encloses(candidate, (binding.declarations[0] as unknown as Ast).start),
			);
			if (!declaring || !isConstantDeclaration(declaring))
				return {
					refusal: `${local.name} uses \`${binding.name}\`, a module variable that can change before the call runs; only imports and constants go with it`,
				};
			if (included.has(declaring)) continue;
			included.add(declaring);
			pending.push(declaring);
		}
	}
	const declarations = statements
		.filter((statement) => included.has(statement))
		.map((statement) => source.slice(statement.start, statement.end));
	return {
		source: [
			...imports.values(),
			...declarations,
			`export { ${local.name} as ${BUILD_CALL_EXPORT} };`,
		].join('\n'),
	};
}

function topLevelBindingsNamedIn(module: AnalyzedModule, statement: Ast): Binding[] {
	return module.references.flatMap((reference) => {
		const node = reference.node as unknown as Ast;
		if (reference.inTypePosition || node.start < statement.start || node.end > statement.end)
			return [];
		const binding = reference.binding;
		return binding && binding.scope.id === module.rootScope.id ? [binding] : [];
	});
}

function encloses(statement: Ast, offset: number): boolean {
	return statement.start <= offset && offset < statement.end;
}

function isConstantDeclaration(statement: Ast): boolean {
	const declaration =
		statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration'
			? (statement.declaration as Ast | null)
			: statement;
	if (declaration?.type === 'VariableDeclaration') return declaration.kind === 'const';
	return declaration?.type === 'FunctionDeclaration' || declaration?.type === 'ClassDeclaration';
}

function importLine(binding: Binding): string {
	const record = binding.import!;
	const from = JSON.stringify(record.specifier);
	if (record.kind === 'namespace') return `import * as ${binding.name} from ${from};`;
	if (record.name === 'default') return `import ${binding.name} from ${from};`;
	const name = record.name === binding.name ? binding.name : `${record.name} as ${binding.name}`;
	return `import { ${name} } from ${from};`;
}
