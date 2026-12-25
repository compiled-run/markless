// The making of a thread's own worktree, step by step, while the agent waits for it. After T3 Code's WorktreeSetupCard.tsx (MIT).
import { worktreeSetupStageLabel } from '@t3tools/client-runtime/contract-labels';
import { worktreeSetupAgentStarted, worktreeSetupSettledTurn } from '@t3tools/client-runtime/worktree-setup';
import type { WorktreeSetupSnapshot, WorktreeSetupStage } from '@t3tools/contracts';
import { formatDuration } from '@t3tools/shared/orchestrationTimingCopy';

export interface SetupStage {
	readonly id: string;
	readonly status: WorktreeSetupStage['status'];
	readonly label: string;
	readonly note: string;
	/** When it began, on this computer's clock, while it still runs; else 0. */
	readonly since: number;
	readonly took: string;
	/** The last lines a setup script wrote. */
	readonly output: readonly { readonly key: number; readonly text: string }[];
}

export interface SetupView {
	readonly phase: WorktreeSetupSnapshot['phase'];
	readonly title: string;
	readonly tone: 'plain' | 'warning' | 'failed';
	/** The agent works already: what is left of the setup is one line. */
	readonly isBehind: boolean;
	readonly took: string;
	readonly error: string;
	readonly stages: readonly SetupStage[];
	readonly facts: readonly { readonly name: string; readonly value: string }[];
	readonly mayCancel: boolean;
	readonly terminalId: string;
}

const OUTPUT_LINES = 4;

export function setupTitle({ phase, stages }: Pick<WorktreeSetupSnapshot, 'phase' | 'stages'>): string {
	if (phase === 'running') return 'Setting up worktree…';
	if (phase === 'failed') return 'Worktree setup failed';
	if (phase === 'cancelled') return 'Worktree setup cancelled';
	return stages.some((stage) => stage.status === 'failed') ? 'Worktree ready, setup script failed' : 'Worktree ready';
}

function tookOf(startedAt: string | null, endedAt: string | null): string {
	const took = Date.parse(endedAt ?? '') - Date.parse(startedAt ?? '');
	return Number.isFinite(took) ? formatDuration(Math.max(0, took)) : '';
}

function noteOf(stage: WorktreeSetupStage): string {
	if (stage.status === 'pending') return '';
	if (stage.status === 'skipped') return stage.detail ?? 'skipped';
	return stage.id === 'checkout' && stage.status === 'running' && stage.percent !== null ? `${stage.percent}%` : (stage.detail ?? '');
}

function outputOf(stage: WorktreeSetupStage): SetupStage['output'] {
	const isShown = stage.id === 'setup-script' && (stage.status === 'failed' || (stage.status === 'running' && stage.tail.length > 0));
	return isShown ? Array.from({ length: OUTPUT_LINES }, (_, key) => ({ key, text: stage.tail[stage.tail.length - OUTPUT_LINES + key] ?? '' })) : [];
}

export function setupView(snapshot: WorktreeSetupSnapshot, isBehind: boolean, clockAhead: number, projectFolder: string): SetupView {
	const isRunning = snapshot.phase === 'running';
	const isChecking = snapshot.stages.some((stage) => stage.id === 'check-project' && stage.status === 'running');
	const script = snapshot.stages.find((stage) => stage.id === 'setup-script');
	const facts = [
		{ name: 'Project', value: isChecking ? projectFolder : '' },
		{ name: 'Branch', value: snapshot.branch ?? '' },
		{ name: 'Base', value: snapshot.baseRef ?? '' },
		{ name: 'Path', value: snapshot.worktreePath ?? '' },
		{ name: 'Setup', value: snapshot.setupScript?.command ?? '' },
	];
	return {
		phase: snapshot.phase,
		title: setupTitle(snapshot),
		tone: snapshot.phase === 'failed' ? 'failed' : snapshot.phase === 'done' && snapshot.stages.some((stage) => stage.status === 'failed') ? 'warning' : 'plain',
		isBehind,
		took: tookOf(snapshot.startedAt, snapshot.endedAt),
		error: snapshot.phase === 'failed' ? (snapshot.error ?? '') : '',
		stages: snapshot.stages.map((stage) => {
			const isTimed = stage.status !== 'pending' && stage.status !== 'skipped' && stage.startedAt !== null;
			const endedAt = stage.endedAt ?? snapshot.endedAt;
			return {
				id: stage.id,
				status: stage.status,
				label: stage.id === 'setup-script' && snapshot.setupScript ? snapshot.setupScript.name : worktreeSetupStageLabel(stage.id),
				note: noteOf(stage),
				since: isTimed && endedAt === null && isRunning ? Date.parse(stage.startedAt!) - clockAhead : 0,
				took: isTimed ? tookOf(stage.startedAt, endedAt) : '',
				output: outputOf(stage),
			};
		}),
		facts: facts.filter((fact) => fact.value !== ''),
		mayCancel: isRunning && !isChecking && !isBehind,
		terminalId: script && script.status !== 'pending' ? (snapshot.setupScript?.terminalId ?? '') : '',
	};
}

export interface SetupPlace {
	/** The agent works already. */
	readonly isBehind: boolean;
	/** Until then the setup is what goes on: no "Thinking" line beside it. */
	readonly isWork: boolean;
	/** The row it stands before. */
	readonly at: number;
	/** The conversation has no "Working for" row above it yet. */
	readonly needsWorking: boolean;
}

/** Where T3 puts the setup among the rows of a conversation. */
export function setupPlace(snapshot: WorktreeSetupSnapshot, hasRunStarted: boolean, rows: readonly { readonly kind: string }[], messagesSentAt: readonly string[]): SetupPlace {
	const isBehind = worktreeSetupAgentStarted(snapshot) && hasRunStarted;
	const isWork = !isBehind && (snapshot.phase === 'running' || snapshot.phase === 'done');
	const messages = rows.flatMap((row, at) => (row.kind === 'user' ? [at] : []));
	const turn = isBehind ? worktreeSetupSettledTurn(snapshot, messagesSentAt) : -1;
	if (turn > 0) return { isBehind, isWork, at: messages[turn + 1] ?? rows.length, needsWorking: false };
	const working = isWork ? rows.findIndex((row) => row.kind === 'working') : -1;
	if (working >= 0) return { isBehind, isWork, at: working + 1, needsWorking: false };
	return { isBehind, isWork, at: messages.length > 0 ? messages[0]! + 1 : rows.length, needsWorking: isWork };
}
