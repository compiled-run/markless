import type { BindingPattern, Expression, ProgramStatement } from '@markless/yuku/yuku';
import { getIdentifierName } from '../../ast/nodes.ts';
import { expressionSource, expressionSourceOrFallback } from '../../ast/source.ts';
import { declarationOf } from '../../ast/tsrx.ts';
import {
	moduleScopeGraphCreationDiagnostic,
	frameworkImportRequiredDiagnostic,
	moduleScopeElementDiagnostic,
} from './diagnostics.ts';
import { evaluateSyncPolicyConstant } from './collect-state.ts';
import { getFrameworkApiForCall, getCallName, isFrameworkApiName } from './imports.ts';
import { collectSharedDefinition } from './collect-shared.ts';
import { collectStorageBinding } from './collect-storage.ts';
import type { WalkState } from './types.ts';

export function collectModuleScopeGraphCreation(
	statement: ProgramStatement,
	state: WalkState,
): void {
	const declaration = declarationOf(statement);
	if (declaration.type !== 'VariableDeclaration') return;

	for (const { id, init } of declaration.declarations) {
		const callName = getCallName(init);
		const frameworkApi = getFrameworkApiForCall(init, state.frameworkApiImports);
		const name = getIdentifierName(id);

		if (name) {
			state.graph.localDeclarations.push({
				name,
				scope: 'module',
				aliasOf: moduleAliasTarget(init, state),
			});
		}

		if (declaration.kind === 'const' && name) {
			const constant = evaluateSyncPolicyConstant(init);
			if (constant.ok) {
				state.graph.syncPolicyConstants.push({
					name,
					value: constant.value,
				});
			}
		}

		if (init?.type !== 'CallExpression') continue;

		if (callName && isFrameworkApiName(callName) && !frameworkApi) {
			state.graph.diagnostics.push(
				frameworkImportRequiredDiagnostic(callName, init, state.filename),
			);
			continue;
		}

		if (frameworkApi === 'shared' && name) {
			collectSharedDefinition({ name, init, state });
			continue;
		}

		if (frameworkApi === 'storage' && name) {
			if (declaration.kind === 'let' || declaration.kind === 'const') {
				collectStorageBinding({ name, id, init, declarationKind: declaration.kind, state });
			}
			continue;
		}

		if (frameworkApi === 'element') {
			state.graph.diagnostics.push(
				moduleScopeElementDiagnostic(
					moduleScopeDeclarationName(id, state.source),
					init,
					state.filename,
				),
			);
			continue;
		}

		if (frameworkApi !== 'state' && frameworkApi !== 'computed') continue;

		state.graph.diagnostics.push(
			moduleScopeGraphCreationDiagnostic(
				moduleScopeDeclarationName(id, state.source),
				frameworkApi,
				init,
				state.filename,
			),
		);
	}
}

function moduleScopeDeclarationName(id: BindingPattern, source: string): string {
	return getIdentifierName(id) ?? expressionSourceOrFallback(id, source, 'graph binding');
}

function moduleAliasTarget(init: Expression | null, state: WalkState): string | undefined {
	if (!init) return undefined;
	const source = expressionSource(init, state.source);
	const declaration = state.graph.localDeclarations.find(
		(candidate) => candidate.scope === 'module' && candidate.name === source,
	);
	return declaration?.aliasOf ?? declaration?.name;
}
