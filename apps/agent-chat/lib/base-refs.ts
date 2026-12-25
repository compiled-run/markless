// The branches a thread's changes can be compared with. After T3 Code's apps/web/src/lib/baseRefChoices.ts (MIT).
import type { VcsRef } from '@t3tools/contracts';
import { connectedClient, readOnce, threadFolder } from './t3-client.ts';

export interface BaseRef {
	/** What to compare with; '' lets T3 pick. */
	readonly ref: string;
	readonly label: string;
	readonly note: string;
}

const AUTOMATIC: BaseRef = { ref: '', label: 'Automatic', note: '' };

export function baseRefChoices(local: readonly VcsRef[], remote: readonly VcsRef[]): BaseRef[] {
	const branchName = (ref: VcsRef) => (ref.remoteName && ref.name.startsWith(`${ref.remoteName}/`) ? ref.name.slice(ref.remoteName.length + 1) : ref.name);
	const names = new Set(local.map((ref) => ref.name));
	return [
		...local.map((ref) => ({ ref: ref.name, label: ref.name, note: '' })),
		...remote.map((ref) => ({ ref: ref.name, label: ref.name, note: names.has(branchName(ref)) ? 'Remote' : 'Remote only' })),
	];
}

export async function findBaseRefs(origin: string, threadId: string, query: string, head: string): Promise<{ readonly refs: readonly BaseRef[]; readonly note: string }> {
	const { registry, environmentId, vcs } = await connectedClient(origin);
	const cwd = threadFolder(origin, environmentId, threadId);
	if (cwd === null) return { refs: [], note: 'This thread has no folder yet.' };
	const needle = query.trim();
	const list = (refKind: 'local' | 'remote') =>
		readOnce(registry, vcs.listRefs({ environmentId, input: { cwd, includeMatchingRemoteRefs: true, refKind, limit: 100, ...(needle ? { query: needle } : {}) } }));
	try {
		const [local, remote] = await Promise.all([list('local'), list('remote')]);
		const refs = [...(needle ? [] : [AUTOMATIC]), ...baseRefChoices(local.refs.filter((ref) => ref.name !== head), remote.refs)];
		return { refs, note: refs.length === 0 ? 'No matching refs.' : '' };
	} catch {
		return { refs: [], note: 'The branches could not be read.' };
	}
}
