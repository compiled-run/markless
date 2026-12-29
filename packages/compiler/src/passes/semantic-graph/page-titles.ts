import type { SemanticGraphDiagnostic } from '../../artifacts.ts';
import { componentExportNames } from '../../ast/component-exports.ts';
import { getElementTagName, moduleComponents } from '../../ast/tsrx.ts';
import { sourceSpan } from '../../ast/source.ts';
import { findAll } from '../../js-ast.ts';
import { pageTitleIgnoredDiagnostic } from './diagnostics.ts';
import type { ModuleSemantics } from './shared-ast.ts';

/** The page's own `<title>`s, which a browser passes over when the document already has one. */
export function collectIgnoredPageTitles(
	semantics: ModuleSemantics,
	filename: string,
): SemanticGraphDiagnostic[] {
	const { program } = semantics;
	const names = componentExportNames(program);
	const page = moduleComponents(program).find(({ name }) => names.get(name)?.includes('default'));
	if (!page) return [];
	return findAll(page.block, 'JSXElement').flatMap((element) =>
		element.type === 'JSXElement' &&
		getElementTagName(element) === 'title' &&
		isInHtml(element, semantics)
			? [pageTitleIgnoredDiagnostic(sourceSpan(element, filename))]
			: [],
	);
}

// An <svg> has titles of its own, and a component may put its children in one.
function isInHtml(
	title: Parameters<ModuleSemantics['parentOf']>[0],
	semantics: ModuleSemantics,
): boolean {
	for (let node = semantics.parentOf(title); node; node = semantics.parentOf(node)) {
		if (node.type === 'JSXAttribute') return false;
		if (node.type !== 'JSXElement') continue;
		const tag = getElementTagName(node);
		if (!tag || tag === 'svg' || !/^[a-z][^.]*$/.test(tag)) return false;
	}
	return true;
}
