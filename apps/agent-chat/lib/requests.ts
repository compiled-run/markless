// What the open thread waits for, read with T3 Code's own rules: approvals, questions and whether Stop has something to stop.
import {
	buildPendingUserInputAnswers,
	normalizeSelectedOptionValues,
	type PendingUserInputDraftAnswer,
	setPendingUserInputCustomAnswer,
	togglePendingUserInputOptionSelection,
} from '@t3tools/client-runtime/state/pending-user-input';
import { deriveThreadRuntime, threadRuntimeHasInterruptibleRun } from '@t3tools/client-runtime/state/thread-execution';
import {
	approvalTextParts,
	derivePendingThreadRequests,
	type ThreadPendingApproval,
	type ThreadUserInputQuestion,
} from '@t3tools/client-runtime/state/thread-requests';
import type { OrchestrationV2ThreadProjection, ProviderApprovalDecision } from '@t3tools/contracts';

export interface ApprovalChoice {
	// Workaround: a handler in a list inside a row component reads that component's props as undefined.
	readonly requestId: string;
	readonly decision: ProviderApprovalDecision;
	readonly label: string;
	readonly warning: string;
}

export interface ApprovalPart {
	readonly key: string;
	readonly text: string;
	/** `text` is the name of a character a screen would not draw, so nothing in the request stays hidden. */
	readonly named: boolean;
}

export interface ApprovalView {
	readonly id: string;
	readonly label: string;
	readonly detailLabel: string;
	readonly command: boolean;
	readonly appName: string;
	readonly reason: string;
	readonly parts: readonly ApprovalPart[];
	readonly hiddenLength: number;
	readonly tail: readonly ApprovalPart[];
	/** Decline and Approve, always in view. */
	readonly choices: readonly ApprovalChoice[];
	/** The rest, behind "More approval options". */
	readonly more: readonly ApprovalChoice[];
	readonly answerable: boolean;
}

export interface QuestionView {
	readonly id: string;
	readonly questions: readonly ThreadUserInputQuestion[];
	readonly dismissible: boolean;
	readonly answerable: boolean;
}

export type QuestionDrafts = Readonly<Record<string, PendingUserInputDraftAnswer>>;

const APPROVAL_LABELS: Record<ThreadPendingApproval['requestKind'], { readonly label: string; readonly detail: string }> = {
	command: { label: 'Command approval', detail: 'Command' },
	'file-change': { label: 'File change approval', detail: 'File change' },
	'file-read': { label: 'File read approval', detail: 'File to read' },
	permission: { label: 'App permission approval', detail: 'Permission request' },
	'mcp-elicitation': { label: 'App access approval', detail: 'App access request' },
};

const DEFAULT_CHOICES: readonly Omit<ApprovalChoice, 'requestId'>[] = [
	{ decision: 'cancel', label: 'Cancel', warning: '' },
	{ decision: 'decline', label: 'Decline', warning: '' },
	{ decision: 'acceptForSession', label: 'Always allow this session', warning: '' },
	{ decision: 'accept', label: 'Approve', warning: '' },
];

const isPrimary = (choice: ApprovalChoice) => choice.decision === 'decline' || choice.decision === 'accept';

function partsOf(parts: ReturnType<typeof approvalTextParts>['parts']): ApprovalPart[] {
	return parts.map((part, index) => ({ key: String(index), text: part.text, named: part.named === true }));
}

/** `mayRemember`: this session may write settings, which "Always allow in this project" needs. */
function approvalView(approval: ThreadPendingApproval, mayRemember: boolean): ApprovalView {
	const kind = APPROVAL_LABELS[approval.requestKind];
	const text = approvalTextParts(approval.detail || kind.label);
	const choices: readonly ApprovalChoice[] = (
		approval.options
			?.filter((option) => option.scope !== 'project' || mayRemember)
			.map((option) => ({
				decision: option.decision,
				label: option.scope === 'project' ? 'Always allow in this project' : option.label,
				warning: option.warning ?? '',
			})) ?? DEFAULT_CHOICES
	).map((choice) => ({ ...choice, requestId: approval.requestId }));
	return {
		id: approval.requestId,
		label: kind.label,
		detailLabel: kind.detail,
		command: approval.requestKind === 'command',
		appName: approval.appName ?? '',
		reason: approval.reason ?? '',
		parts: partsOf(text.parts),
		hiddenLength: text.hiddenLength,
		tail: partsOf(text.tail),
		choices: choices.filter(isPrimary),
		more: choices.filter((choice) => !isPrimary(choice)),
		answerable: approval.responseCapability === 'live',
	};
}

const GONE: ApprovalView = {
	id: '',
	label: '',
	detailLabel: '',
	command: false,
	appName: '',
	reason: '',
	parts: [],
	hiddenLength: 0,
	tail: [],
	choices: [],
	more: [],
	answerable: false,
};

export function approvalOf(approvals: readonly ApprovalView[], id: string): ApprovalView {
	return approvals.find((approval) => approval.id === id) ?? GONE;
}

export interface PendingWork {
	readonly approvals: readonly ApprovalView[];
	readonly questions: readonly QuestionView[];
	/** A run is preparing, starting, running or waiting: Stop has something to stop. */
	readonly stoppable: boolean;
}

export function pendingWork(projection: OrchestrationV2ThreadProjection, mayRemember: boolean): PendingWork {
	const pending = derivePendingThreadRequests(projection);
	const runtime = deriveThreadRuntime(projection);
	return {
		approvals: pending.approvals.map((approval) => approvalView(approval, mayRemember)),
		questions: pending.userInputs.map((input) => ({
			id: input.requestId,
			questions: input.questions,
			dismissible: input.dismissible,
			answerable: input.responseCapability !== 'not_resumable',
		})),
		stoppable: runtime?.status === 'running' || runtime?.status === 'waiting' || threadRuntimeHasInterruptibleRun(runtime),
	};
}

export interface OptionView {
	readonly value: string;
	readonly label: string;
	readonly description: string;
	readonly selected: boolean;
	/** The key that picks it, for the first nine. */
	readonly digit: string;
}

/** The question in front of the reader: T3 asks one at a time, the message box taking the typed answer. */
export interface QuestionStep {
	readonly requestId: string;
	readonly questionId: string;
	readonly header: string;
	readonly text: string;
	readonly multiSelect: boolean;
	readonly options: readonly OptionView[];
	readonly typed: string;
	readonly placeholder: string;
	readonly choiceOnly: boolean;
	readonly number: number;
	readonly count: number;
	readonly dismissible: boolean;
	readonly answerable: boolean;
	readonly canAdvance: boolean;
	readonly submitLabel: string;
}

export function questionStep(request: QuestionView | undefined, drafts: QuestionDrafts, index: number): QuestionStep | null {
	const question = request?.questions[index];
	if (!request || !question) return null;
	const typed = question.allowCustomAnswer === false ? '' : (drafts[question.id]?.customAnswer ?? '');
	const selected = typed.trim() === '' ? normalizeSelectedOptionValues(question, drafts[question.id]?.selectedOptionValues) : [];
	const last = index === request.questions.length - 1;
	const choiceOnly = question.allowCustomAnswer === false;
	const placeholders = question.options.length === 0 ? 'Type your answer' : 'Type your own answer, or leave this blank to use the selected option';
	const lastLabel = index > 0 ? 'Submit answers' : 'Submit answer';
	return {
		requestId: request.id,
		questionId: question.id,
		header: question.header,
		text: question.question,
		multiSelect: question.multiSelect === true,
		options: question.options.map((option, position) => {
			const value = option.value ?? option.label;
			return {
				value,
				label: option.label,
				description: option.description && option.description !== option.label ? option.description : '',
				selected: selected.includes(value),
				digit: position < 9 ? String(position + 1) : '',
			};
		}),
		typed,
		placeholder: choiceOnly ? 'Choose an option above' : placeholders,
		choiceOnly,
		number: index + 1,
		count: request.questions.length,
		dismissible: request.dismissible,
		answerable: request.answerable,
		canAdvance: buildPendingUserInputAnswers(last ? request.questions : [question], drafts) !== null,
		submitLabel: last ? lastLabel : 'Next question',
	};
}

/** The unsent message kept under `key`. */
export function draftOf(drafts: Readonly<Record<string, string>>, key: string): string {
	return drafts[key] ?? '';
}

export function withOption(request: QuestionView, drafts: QuestionDrafts, questionId: string, value: string): QuestionDrafts {
	const question = request.questions.find((each) => each.id === questionId);
	return question ? { ...drafts, [questionId]: togglePendingUserInputOptionSelection(question, drafts[questionId], value) } : drafts;
}

export function withTyped(request: QuestionView, drafts: QuestionDrafts, questionId: string, text: string): QuestionDrafts {
	const question = request.questions.find((each) => each.id === questionId);
	return question ? { ...drafts, [questionId]: setPendingUserInputCustomAnswer(question, drafts[questionId], text) } : drafts;
}

/** An answer typed before an option was picked is the reader's text: it goes back to the message draft. */
export function setAside(draft: string, typed: string): string {
	if (typed.trim() === '') return draft;
	return draft.trim() === '' ? typed.trim() : `${draft.trimEnd()}\n\n${typed.trim()}`;
}
