// A project may set its worktrees up with commands of its own. They run only once a person has read and approved them. After T3 Code's worktreeLayoutApproval.ts (MIT).
import { managedCapabilityDenial } from '@t3tools/client-runtime/contract-labels';
import { thrownErrorMessage } from '@t3tools/client-runtime/errors';
import { runAtomCommand, squashAtomCommandFailure } from '@t3tools/client-runtime/state/runtime';
import { AuthFilesystemReadScope, AuthTerminalOperateScope, ProjectId, sessionGrantsScope, type WorktreeLayoutCommandKind } from '@t3tools/contracts';
import { connectedClient } from './t3-client.ts';

export interface CommandToApprove {
	readonly kind: WorktreeLayoutCommandKind;
	readonly command: string;
	readonly when: string;
}

const WHEN: Record<WorktreeLayoutCommandKind, string> = {
	create: 'Runs when a worktree thread starts, and when its folder is restored',
	remove: "Runs when a thread's worktree is removed",
};

export type Approval = { readonly outcome: 'proceed' | 'cancelled' } | { readonly outcome: 'blocked'; readonly reason: string };

/** The server refuses commands nobody approved, so a check that fails here leaves the answer to it. */
export async function approveWorktreeCommands(origin: string, projectId: string, ask: (commands: readonly CommandToApprove[]) => Promise<boolean>): Promise<Approval> {
	const { registry, session, server, filesystem, environmentId } = await connectedClient(origin);
	const signedIn = registry.get(session.sessionStateAtom(environmentId));
	const may = (scope: Parameters<typeof sessionGrantsScope>[1]) => signedIn._tag === 'Success' && sessionGrantsScope(signedIn.value, scope);
	if (!may(AuthFilesystemReadScope)) return { outcome: 'proceed' };
	const input = { projectId: ProjectId.make(projectId) };
	const read = await runAtomCommand(registry, filesystem.readLayoutCommands, { environmentId, input }, { reportFailure: false, reportDefect: false });
	if (read._tag !== 'Success') return { outcome: 'proceed' };
	const commands = read.value.commands.filter((command) => !command.approved).map(({ kind, command }) => ({ kind, command, when: WHEN[kind] }));
	if (commands.length === 0 || managedCapabilityDenial(registry.get(server.configValueAtom(environmentId))?.managedPolicy, 'worktreeLayoutCommands') !== undefined) return { outcome: 'proceed' };
	if (!may(AuthTerminalOperateScope)) {
		return { outcome: 'blocked', reason: 'This project sets up worktrees with its own command, which nobody has approved as it is written now. This connection cannot approve it: approve it from a client that can use the terminal.' };
	}
	if (!(await ask(commands))) return { outcome: 'cancelled' };
	const approved = await runAtomCommand(registry, filesystem.approveLayoutCommands, { environmentId, input: { ...input, approvals: commands.map(({ kind, command }) => ({ kind, command })) } }, { reportFailure: false });
	return approved._tag === 'Success' ? { outcome: 'proceed' } : { outcome: 'blocked', reason: thrownErrorMessage(squashAtomCommandFailure(approved)) ?? 'Could not approve the worktree layout command.' };
}

let answer: ((isApproved: boolean) => void) | undefined;

/** Waits for the reader's answer; asking again declines what was asked before. */
export function awaitAnswer(): Promise<boolean> {
	answer?.(false);
	return new Promise((resolve) => {
		answer = resolve;
	});
}

export function giveAnswer(isApproved: boolean): void {
	answer?.(isApproved);
	answer = undefined;
}
