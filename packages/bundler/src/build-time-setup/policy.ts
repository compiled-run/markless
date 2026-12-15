import type { CallReachResult, ModuleCallReach } from '@markless/compiler';
import { isNodeBuiltinSpecifier } from '../vite/browser-node-guard.ts';

/** `proven`: the analysis showed it. `checked`: running the call at build time showed it, for this build's inputs. */
export type SetupReason = { readonly basis: 'proven' | 'checked'; readonly text: string };

const PAGE_ONLY_KINDS = new Set(['page', 'gpu', 'worker', 'locale', 'memory', 'code']);
const WRITER_HOW: Record<NonNullable<CallReachResult['changingReads'][number]['writer']>['how'], string> = {
	write: 'may write into it',
	escape: 'hands it to code the analysis does not follow',
	call: 'calls a method of it',
	'opaque-import': 'imports modules by a name the analysis cannot read',
	dependency: 'belongs to a dependency, whose other modules are not analysed',
	'load-outside': 'writes into it while it loads, and the build does not load that module before the call',
	'load-order': 'writes into it while it loads, as another module that does not import it, or that it does not import, does: the two can load in either order',
};

type Display = (path: string) => string;

/** Why the analysis alone rules the call out; empty when the build may go on to run it. */
export function provenRefusals(
	reach: CallReachResult,
	factsOf: (module: string) => ModuleCallReach | undefined,
	display: Display,
): SetupReason[] {
	const place = (site: { module: string; offset: number }) =>
		`${display(site.module)}@${site.offset}`;
	const reasons: SetupReason[] = [];
	for (const entry of reach.unfollowable) {
		if (
			entry.reason === 'unresolved-import' &&
			entry.detail &&
			isNodeBuiltinSpecifier(entry.detail)
		) {
			reasons.push({
				basis: 'proven',
				text: `imports ${entry.detail}, a Node built-in, at ${place(entry)}: the build would run it with powers page code never has`,
			});
			continue;
		}
		const detail = entry.detail ? ` ${entry.detail}` : '';
		reasons.push({
			basis: 'proven',
			text: `cannot be followed: ${entry.reason}${detail} at ${place(entry)}`,
		});
	}
	for (const read of reach.hostReads) {
		if (read.onlyWhere) {
			reasons.push({
				basis: 'proven',
				text: `reads ${read.name} where ${read.onlyWhere} exists, at ${place(read)}${read.atImport ? ' (at import)' : ''}: the page could compute something else`,
			});
			continue;
		}
		if (read.kind === 'timer') {
			reasons.push({
				basis: 'proven',
				text: `waits on ${read.name} at ${place(read)}: the page would see the wait, a stored result would skip it`,
			});
			continue;
		}
		if (read.kind === 'node') {
			reasons.push({
				basis: 'proven',
				text: `uses ${read.name}, which only Node has, at ${place(read)}: the build would run it with powers page code never has`,
			});
			continue;
		}
		if (PAGE_ONLY_KINDS.has(read.kind))
			reasons.push({
				basis: 'proven',
				text: `runs on the visitor's machine: reads ${read.name} (${read.kind}) at ${place(read)}`,
			});
	}
	for (const write of reach.moduleWrites) {
		reasons.push({
			basis: 'proven',
			text: factsOf(write.module)?.exports[write.name]
				? `writes ${write.name}, which its module exports, at ${place(write)}: code outside the call may read it`
				: `changes ${write.name} at ${place(write)}, ${write.closure === undefined ? 'a value its module keeps' : 'a value a function keeps between its calls'}: the page would lose that change once the result is stored`,
		});
	}
	for (const read of reach.changingReads) {
		const writer = read.writer ? ` (${place(read.writer)} ${WRITER_HOW[read.writer.how]})` : '';
		reasons.push({
			basis: 'proven',
			text: `reads ${read.name} at ${place(read)}, which can change ${read.closure === undefined ? 'after its module loads' : 'between calls'}${writer}: the page could get another result than the build`,
		});
	}
	return [...new Map(reasons.map((reason) => [reason.text, reason])).values()];
}

/** What the analysis leaves to the runs to settle: clock and randomness reads, and fetches. */
export function readsNeedingRuns(reach: CallReachResult): string[] {
	const kinds = new Set(
		reach.hostReads.filter((read) => !read.onlyWhere).map((read) => read.kind),
	);
	return ['clock', 'random', 'network'].filter((kind) => kinds.has(kind as never));
}
