// The problem list under a block's result: one entry per message, each line a button that reveals it.
import type { CodeDiagnostic } from './protocol.ts';

/** One entry per distinct message, carrying every place it was reported. */
export function groupProblems(
	problems: readonly CodeDiagnostic[],
): Array<{ readonly first: CodeDiagnostic; readonly places: readonly CodeDiagnostic[] }> {
	const groups = new Map<string, CodeDiagnostic[]>();
	for (const problem of problems) {
		const key = `${problem.file}\n${problem.message}`;
		groups.set(key, [...(groups.get(key) ?? []), problem]);
	}
	return [...groups.values()].map((places) => ({ first: places[0]!, places }));
}

/** The Markless error code a problem message starts with, if any. */
export function errorCodeOf(message: string): string | undefined {
	return /^MARKLESS_[A-Z0-9_]+/.exec(message)?.[0];
}

type ProblemGroup = ReturnType<typeof groupProblems>[number];

/** What one problem entry says: the message in plain words, and what only a reader who opens it sees. */
export function problemNote(group: ProblemGroup): {
	readonly message: string;
	readonly more?: { readonly detail?: string; readonly code?: string };
} {
	const code = errorCodeOf(group.first.message);
	const message = code
		? group.first.message.slice(code.length).replace(/^:\s*/, '')
		: group.first.message;
	const detail = group.first.detail;
	if (!code && !detail) return { message };
	return { message, more: { ...(detail ? { detail } : {}), ...(code ? { code } : {}) } };
}

export function problemItem(
	group: ProblemGroup,
	reveal: (problem: CodeDiagnostic) => void,
): HTMLLIElement {
	const item = document.createElement('li');
	const head = document.createElement('p');
	head.className = 'code-problem-head';
	const located = group.places.filter((place) => place.line > 0);
	if (located.length === 0) head.append(group.first.file || 'While running');
	else
		for (const place of located) {
			const jump = document.createElement('button');
			jump.type = 'button';
			jump.className = 'code-problem-where';
			jump.textContent = `${place.file}, line ${place.line}`;
			jump.setAttribute('aria-label', `Go to ${place.file} line ${place.line}`);
			jump.addEventListener('click', () => reveal(place));
			head.append(jump, ' ');
		}
	const note = problemNote(group);
	const message = document.createElement('p');
	message.className = 'code-problem-message';
	message.textContent = note.message;
	item.append(head, message);
	if (note.more) {
		const more = document.createElement('details');
		more.className = 'code-problem-detail';
		const summary = document.createElement('summary');
		summary.textContent = group.first.severity === 'warning' ? 'More about this warning' : 'More about this error';
		more.append(summary);
		if (note.more.detail) more.append(note.more.detail);
		if (note.more.code) {
			const link = document.createElement('a');
			link.className = 'code-problem-code';
			link.href = `/errors/${note.more.code}`;
			link.textContent = note.more.code;
			more.append(link);
		}
		item.append(more);
	}
	return item;
}
