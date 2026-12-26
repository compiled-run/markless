import type { Reference } from '@markless/yuku/yuku';
import { analyzeModule, unresolvedReferences, type AnalyzedModule } from '../../js-ast.ts';

type FragmentKind = 'expression' | 'declaration';
type Dependencies = {
	readonly names: ReadonlySet<string>;
	/** Per free name, the members it is read through, or null when some use of it is not a plain `.member` read. */
	readonly memberReads: ReadonlyMap<string, ReadonlySet<string> | null>;
	readonly analysisFailed: boolean;
};

export function createResidueDependencyReader() {
	const cache = new Map<string, Dependencies>();
	return (source: string, kind: FragmentKind): Dependencies => {
		const key = `${kind}:${source}`;
		const cached = cache.get(key);
		if (cached) return cached;
		let result: Dependencies;
		try {
			const module = analyzeModule(kind === 'expression' ? `(${source});` : source, {
				path: 'markless-residue.ts',
			});
			const references = unresolvedReferences(module).filter(
				(reference) => !reference.inTypePosition,
			);
			result = {
				names: new Set(references.map((reference) => reference.name)),
				memberReads: memberReadsOf(module, references),
				analysisFailed: module.diagnostics.some(
					(diagnostic) => diagnostic.severity === 'error',
				),
			};
		} catch {
			result = { names: new Set(), memberReads: new Map(), analysisFailed: true };
		}
		cache.set(key, result);
		return result;
	};
}

function memberReadsOf(
	module: AnalyzedModule,
	references: ReadonlyArray<Reference>,
): ReadonlyMap<string, ReadonlySet<string> | null> {
	const reads = new Map<string, Set<string> | null>();
	for (const reference of references) {
		if (reads.get(reference.name) === null) continue;
		const parent = module.parentOf(reference.node);
		const member =
			parent?.type === 'MemberExpression' &&
			parent.object === reference.node &&
			!parent.computed &&
			parent.property.type === 'Identifier' &&
			!reference.isWrite
				? parent.property.name
				: null;
		if (member === null) {
			reads.set(reference.name, null);
			continue;
		}
		const members = reads.get(reference.name) ?? new Set<string>();
		members.add(member);
		reads.set(reference.name, members);
	}
	return reads;
}

export function residueReferences(dependencies: Dependencies, name: string): boolean {
	return dependencies.analysisFailed || dependencies.names.has(name);
}
