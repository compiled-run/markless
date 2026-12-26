import { isIdentifierName } from '@markless/yuku/yuku/utils';
import { analyzeModule } from '../js-ast.ts';

/**
 * What the other files see of one that does not compile: every name its last good text exported, typed
 * `any`, so the mistake shows once, in the file that holds it.
 */
export function exportStub(lastGood: string | undefined): string {
	const lines: string[] = [];
	const names = new Set<string>();
	for (const entry of lastGood === undefined ? [] : analyzeModule(lastGood).exports) {
		const { kind, name, specifier } = entry;
		const type = entry.typeOnly ? 'type ' : '';
		const from = JSON.stringify(specifier);
		if (kind === 'star') lines.push(`export ${type}* from ${from};`);
		else if (name === null) continue;
		else if (kind === 'namespace')
			lines.push(`export ${type}* as ${exportName(name)} from ${from};`);
		else if (kind === 'reExport')
			lines.push(
				`export ${type}{ ${exportName(entry.fromName ?? name)} as ${exportName(name)} } from ${from};`,
			);
		else if (kind === 'named') names.add(name);
	}
	for (const [index, name] of [...names].entries())
		lines.push(
			`declare const _$${index}: any;`,
			`type _$${index} = any;`,
			`export { _$${index} as ${exportName(name)} };`,
		);
	return `${lines.join('\n') || 'export {};'}\n`;
}

function exportName(name: string): string {
	return isIdentifierName(name) ? name : JSON.stringify(name);
}
