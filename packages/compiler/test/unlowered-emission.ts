import { parseModule } from '../src/js-ast.ts';
import type { EmissionPrintInput } from '../src/passes/emit-codegen.ts';

/** A module's print input with a component added that nothing lowered from TSRX. */
export function withUnloweredComponent<T extends EmissionPrintInput>(input: T): T {
	const { body } = parseModule('function Unlowered() @{ <p>text</p> }', 'Unlowered.tsrx');
	return { ...input, program: { ...input.program, body: [...input.program.body, ...body] } };
}
