import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import { UNLINKED_RENDER } from './support/unlinked-render.ts';

const source = `
import { computed, state } from '@markless/core';

export default function Accounts() @{
	let picked = state<number | null>(null);
	<div>
		<button onClick={() => (picked = 7)}>open</button>
		@if (picked !== null) {
			<Ledger account={picked} />
		}
	</div>
}

function Ledger({ account }: { account: number }) @{
	const entries = computed(async () => ({ total: account * 10 }));
	@try { <p>{entries.total}</p> } @pending { <p>loading</p> }
}
`;

test.fails('the arm refusal first offers keeping the state beside the @if, and hidden last with its cost', async () => {
	const result = await compileTsrxModule({
		filename: 'src/accounts.tsrx',
		source: source + UNLINKED_RENDER,
		symbols: [],
	});
	const refusal = collectTsrxModuleDiagnostics(result).find(
		(diagnostic) => diagnostic.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
	);
	const suggestion = refusal?.suggestions?.[0]?.message ?? '';
	const offered = [
		'Keep the state that decides this @if in the component that holds the @if, not in a prop passed to it',
		'import it from its own file',
		'keep the @if content to plain elements, text, and state reads',
		'As a last resort, render the component outside the @if and hide it with the `hidden` attribute',
		'hidden content stays in the page',
	].map((text) => suggestion.indexOf(text));
	expect(offered).not.toContain(-1);
	expect(offered).toEqual([...offered].sort((a, b) => a - b));
	expect(JSON.stringify(collectTsrxModuleDiagnostics(result))).not.toContain('marklessProps');
	const shipped = await compileTsrxModule({ filename: 'src/accounts.tsrx', source, symbols: [] });
	expect(
		collectTsrxModuleDiagnostics(shipped).some(
			(diagnostic) => diagnostic.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
		),
	).toBe(false);
});
