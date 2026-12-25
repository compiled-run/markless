import { computed, element } from '@markless/core';
import { modal } from '@markless/ui';
import { focusOnOpen } from '../lib/focus.ts';
import { git } from '../lib/git.tsrx';

const BUTTON = 'min-h-8 cursor-pointer rounded-(--control-radius) border border-border bg-card px-2.5 py-1 text-sm font-medium text-foreground shadow-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-64 sm:min-h-7';

// Asked before anything is pushed to the default branch.
export default function DefaultBranchDialog() @{
	const repo = git();
	const question = computed(() => repo.view.question);
	const answers = element<HTMLDivElement | undefined>();
	const isOpen = computed(() => repo.view.asking === 'default-branch');

	<modal.root
		open={isOpen}
		onChange={(open: boolean) => {
			if (!open) repo.askNothing();
		}}
	>
		<modal.backdrop class="dialog-backdrop">
			<modal.content class="dialog dialog-question">
				@if (isOpen) {
					<span hidden attach={() => focusOnOpen(answers?.querySelector<HTMLElement>('button'))}></span>
				}
				<modal.title class="dialog-title">{question.title}</modal.title>
				<modal.description class="mt-2 text-sm text-muted-foreground">{question.description}</modal.description>
				@if (question.refusal) {
					<p class="mt-2 text-xs text-muted-foreground">{question.refusal}</p>
				}
				<div el={answers} class="mt-10 flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
					<modal.close class={`${BUTTON} sm:me-auto`}>Abort</modal.close>
					<button type="button" disabled={!repo.view.mayWrite} onClick={() => repo.continueOnDefault(false)} class={BUTTON}>{question.continueLabel}</button>
					<button type="button" disabled={!repo.view.mayWrite || question.refusal !== ''} onClick={() => repo.continueOnDefault(true)} class="dialog-primary">{'Check out feature branch & continue'}</button>
				</div>
				<modal.close aria-label="Close" class="dialog-close">
					<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
				</modal.close>
			</modal.content>
		</modal.backdrop>
	</modal.root>
}
