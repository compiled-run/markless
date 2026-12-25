// The clone of the project on the new thread's page.
import { shared, state } from '@markless/core';
import { toaster } from '@markless/ui';
import { actOnClone, type CloneAction, NO_CLONE, watchClone } from './project-clone.ts';

export const cloning = shared(
	() => {
		const toasts = toaster.state();
		const box = state({ view: NO_CLONE, origin: '', projectId: '' });

		return {
			...box,

			watch(origin: string, projectId: string) {
				box.view = NO_CLONE;
				box.origin = origin;
				box.projectId = projectId;
				return watchClone(origin, projectId, (view) => {
					box.view = view;
				});
			},

			/** Whether it was done. */
			async act(action: CloneAction) {
				const problem = await actOnClone(box.origin, box.projectId, action);
				if (problem) toasts.queue = toaster.say(toasts.queue, problem.title, { id: 'project-clone', tone: 'error', description: problem.note, duration: Infinity });
				return problem === undefined;
			},
		};
	},
	{ scope: 'app' },
);
