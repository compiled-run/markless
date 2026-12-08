import { join } from 'node:path';
import { expect, test } from 'vitest';
import { compileRungApp } from '../src/harness/rung.ts';

test("a list inside a list's row reaches Dragon as a list of its own, hung from its parent in the outer row's template", async () => {
	const app = await compileRungApp(join(import.meta.dirname, '..', 'proofs', 's75-styled-nested-rows'));
	const input = app.styleInputs[0]!.input;
	const node = (id: string) => input.nodes.find((candidate) => candidate.id === id);
	const [outer, inner] = input.repeats ?? [];
	expect(input.repeats).toHaveLength(2);
	expect(node(inner!.parent!)).toMatchObject({ element: 'ul', row: outer!.id });
	expect(input.nodes.some((candidate) => 'row' in candidate && candidate.row === inner!.id)).toBe(true);
});
