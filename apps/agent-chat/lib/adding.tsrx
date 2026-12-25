// The dialog that adds a project: what it shows, and what its keys and rows ask for.
import { shared, state } from '@markless/core';
import { toaster } from '@markless/ui';
import { type AddView, NO_ADD } from './add-project.ts';
import { type AddedProject, addProjectSession, startAddProject } from './add-project-host.ts';

export const adding = shared(
	() => {
		const toasts = toaster.state();
		const box = state({ view: NO_ADD as AddView, isOpen: false });

		return {
			...box,

			open() {
				box.view = NO_ADD;
				box.isOpen = true;
			},

			close() {
				box.isOpen = false;
			},

			/** `openProject` is the project on the page; `./` paths start from its folder. */
			watch(origin: string, openProject: string, onAdded: (project: AddedProject) => void) {
				return startAddProject({
					origin,
					openProject,
					onAdded,
					onView: (view) => {
						box.view = view;
					},
					onProblem: (problem) => {
						toasts.queue = toaster.say(toasts.queue, problem.title, { id: 'add-project', tone: 'error', description: problem.note, duration: Infinity });
					},
					onMade: (made) => {
						toasts.queue = toaster.say(toasts.queue, made.title, { id: 'add-project', tone: made.hasCommit ? 'success' : 'warning', description: made.note });
					},
				});
			},

			type(text: string) {
				addProjectSession()?.type(text);
			},

			point(row: string) {
				addProjectSession()?.point(row);
			},

			more() {
				addProjectSession()?.more();
			},

			async pick(row: string) {
				await addProjectSession()?.pick(row);
			},

			async submit() {
				if (await addProjectSession()?.submit()) box.isOpen = false;
			},

			back() {
				if (!addProjectSession()?.back()) box.isOpen = false;
			},

			press(key: string, hasModifier: boolean) {
				const session = addProjectSession();
				if (session === undefined) return;
				if (key === 'Enter') {
					void session.enter(hasModifier).then((isDone) => {
						if (isDone) box.isOpen = false;
					});
					return;
				}
				if (hasModifier) return;
				if (key === 'ArrowDown') session.move(1);
				if (key === 'ArrowUp') session.move(-1);
				if (key === 'Tab') session.complete();
				if (key === 'Backspace' && box.view.query === '') session.back();
			},
		};
	},
	{ scope: 'app' },
);
