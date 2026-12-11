import {
	analyzeModule,
	evaluateConstantExpression,
	findAll,
	type AnalyzedModule,
} from '@markless/compiler';

type Ast = { readonly type: string; readonly start: number; readonly end: number } & Record<
	string,
	unknown
>;

/** A call to an imported function whose arguments the build knows: what the build may run ahead of time. */
export type SetupCall = {
	readonly start: number;
	readonly end: number;
	readonly specifier: string;
	readonly exportName: string;
	readonly args: readonly unknown[];
};

/** A call that looks like setup but is not a candidate, and why. */
export type SetupCallRefusal = {
	readonly start: number;
	readonly callee: string;
	readonly reason: string;
};

const NOT_CONSTANT = { ok: false } as const;

export function setupCalls(
	source: string,
	filename: string,
): { calls: SetupCall[]; refused: SetupCallRefusal[] } {
	const calls: SetupCall[] = [];
	const refused: SetupCallRefusal[] = [];
	let module: AnalyzedModule;
	try {
		module = analyzeModule(source, { path: filename });
	} catch {
		return { calls, refused };
	}
	for (const node of findAll(module.program, 'CallExpression') as unknown as Ast[]) {
		const call = importedCall(module, node);
		if (!call) continue;
		const args = constantArguments(node);
		if (args) calls.push({ start: node.start, end: node.end, ...call, args });
		else
			refused.push({
				start: node.start,
				callee: call.exportName,
				reason: 'an argument is not known at build time',
			});
	}
	return { calls, refused };
}

function importedCall(
	module: AnalyzedModule,
	call: Ast,
): { specifier: string; exportName: string } | null {
	const callee = call.callee as Ast;
	if (callee.type !== 'Identifier' || call.optional) return null;
	const record = module.referenceOf(callee as never)?.binding?.import;
	if (!record || record.typeOnly || record.kind !== 'named') return null;
	return { specifier: record.specifier, exportName: record.name ?? 'default' };
}

function constantArguments(call: Ast): unknown[] | null {
	const values: unknown[] = [];
	for (const argument of call.arguments as Ast[]) {
		if (argument.type === 'SpreadElement') return null;
		const value = evaluateConstantExpression(argument as never, () => NOT_CONSTANT);
		if (!value.ok) return null;
		values.push(value.value);
	}
	return values;
}
