import { answerDigest, signalledWrites } from '../../changes.ts';
import { checksEverySleep, type pageNames } from '../../data-names.ts';
import type { LoadedAnswer } from '../../../../web/src/render-loaded-answers.ts';

const reported = new Set<string>();
const REPORTS_KEPT = 1_000;

/**
 * Checks a page's narrowing: every value whose answer differs from what the page holds, after signals it slept through,
 * was changed by a write that did not name what the value read. Each such miss is logged once per process, naming the
 * page, the value, the writes and the names; outside production the page is also told, so it fails loudly. A value whose
 * answer differs between two runs with no write between them reads the clock or chance, which no name describes.
 */
export async function narrowingMisses(input: {
	readonly check: string;
	readonly rest: string | undefined;
	readonly held: Readonly<Record<string, unknown>>;
	readonly answers: readonly LoadedAnswer[];
	readonly read: NonNullable<ReturnType<typeof pageNames>>;
	readonly page: string;
	readonly again: () => Promise<readonly LoadedAnswer[]>;
}): Promise<string | undefined> {
	const [at = '', slept = ''] = input.check.split(' ');
	const versions = slept.split(',').filter(Boolean);
	if (versions.at(-1) !== at) return undefined;
	const writes = signalledWrites(at, versions, input.rest);
	if (!writes || writes.length === 0) return undefined;
	const differing: LoadedAnswer[] = [];
	for (const answer of input.answers) {
		const held = input.held[answer.graphNodeId];
		if (typeof held === 'string' && held !== '' && held !== (await answerDigest(answer.snapshot))) differing.push(answer);
	}
	if (differing.length === 0) return undefined;
	const second = new Map((await input.again()).map((answer) => [answer.graphNodeId, answer]));
	const lines: string[] = [];
	for (const answer of differing) {
		const rerun = second.get(answer.graphNodeId);
		const steady = rerun !== undefined && (await answerDigest(rerun.snapshot)) === (await answerDigest(answer.snapshot));
		const names = [...(input.read.named.get(answer.graphNodeId) ?? [])].sort();
		const by = writes.map((write) => write.file);
		const line = steady
			? `narrowing missed a change on ${input.page}: the value ${answer.graphNodeId} changed while it slept through ${[...new Set(by)].join(', ')}. ` +
				`The load read ${list(names)}; the writes named ${list(writes.flatMap((write) => (write.names === 'unknown' ? [] : write.names)))}. ` +
				`A data tool left an effect out of a write's description: the write changed data the load reads, under a name it did not report.`
			: `narrowing cannot check the value ${answer.graphNodeId} on ${input.page}: its answer differs between two runs with no write between them (it reads the clock or chance), so it changes without any write naming it.`;
		const once = `${input.page} ${answer.graphNodeId} ${steady ? by.join() : 'unsteady'}`;
		if (!reported.has(once)) {
			if (reported.size >= REPORTS_KEPT) reported.clear();
			reported.add(once);
			console.error(`[markless-router] ${line}`);
		}
		if (steady) lines.push(line);
	}
	return lines.length > 0 && checksEverySleep() ? lines.join('\n') : undefined;
}

function list(names: readonly string[]): string {
	const shown = [...new Set(names)];
	return shown.length === 0 ? 'nothing' : shown.length > 12 ? `${shown.slice(0, 12).join(', ')} and ${shown.length - 12} more` : shown.join(', ');
}
