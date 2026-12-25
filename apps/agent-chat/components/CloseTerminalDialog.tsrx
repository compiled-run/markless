import { computed, element } from '@markless/core';
import { modal } from '@markless/ui';
import { focusOnOpen } from '../lib/focus.ts';
import { terminals } from '../lib/terminals.tsrx';

// Asked before a terminal is closed: its program stops and what it printed is gone.
export default function CloseTerminalDialog() @{
	const drawer = terminals();
	const isOpen = computed(() => drawer.view.closing.isAsked);
	const answers = element<HTMLDivElement | undefined>();

	<modal.root
		open={isOpen}
		alert
		onChange={(open: boolean) => {
			if (!open) drawer.answerClose(false);
		}}
	>
		<modal.backdrop class="dialog-backdrop">
			<modal.content class="dialog dialog-wide">
				@if (isOpen) {
					<span hidden attach={() => focusOnOpen(answers?.querySelector<HTMLElement>('button'))}></span>
				}
				<modal.title class="dialog-title max-sm:text-center">{`Close terminal "${drawer.view.closing.label}"?`}</modal.title>
				<modal.description class="mt-2 text-sm text-muted-foreground max-sm:text-center">This stops the running process and clears its history.</modal.description>
				<div el={answers} class="mt-10 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
					<modal.close class="min-h-8 cursor-pointer rounded-(--control-radius) border border-border bg-card px-2.5 py-1 text-sm font-medium text-foreground shadow-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:min-h-7">Cancel</modal.close>
					<button type="button" onClick={() => drawer.answerClose(true)} class="min-h-8 cursor-pointer rounded-(--control-radius) bg-destructive px-2.5 py-1 text-sm font-medium text-white shadow-xs outline-none hover:bg-destructive/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-7">Confirm</button>
				</div>
			</modal.content>
		</modal.backdrop>
	</modal.root>
}
