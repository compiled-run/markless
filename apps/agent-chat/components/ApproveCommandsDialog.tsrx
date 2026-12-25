import { computed, element } from '@markless/core';
import { modal } from '@markless/ui';
import { agentChat } from '../lib/agent-chat.tsrx';
import { focusOnOpen } from '../lib/focus.ts';

// Asked before a project's own worktree commands run for the first time, or after their text changed.
export default function ApproveCommandsDialog() @{
	const chat = agentChat();
	const asked = computed(() => chat.toApprove);
	const isOpen = computed(() => chat.toApprove.isAsked);
	const answers = element<HTMLDivElement | undefined>();

	<modal.root
		open={isOpen}
		alert
		onChange={(open: boolean) => {
			if (!open) chat.answerCommands(false);
		}}
	>
		<modal.backdrop class="dialog-backdrop">
			<modal.content class="dialog dialog-commands">
				@if (isOpen) {
					<span hidden attach={() => focusOnOpen(answers?.querySelector<HTMLElement>('button'))}></span>
				}
				<modal.title class="dialog-title max-sm:text-center">Let this project run its worktree commands?</modal.title>
				<modal.description class="mt-2 text-sm text-muted-foreground max-sm:text-center">{asked.project} sets up worktree threads with its own commands from <code>t3.json</code>. They run on this environment's machine with your permissions, outside any agent sandbox. You are asked again whenever their text changes.</modal.description>
				<div class="mt-4 flex flex-col gap-3">
					@for (const command of asked.commands; key command.kind) {
						<div class="flex min-w-0 flex-col gap-1">
							<span class="text-xs text-muted-foreground">{command.when}</span>
							<pre class="m-0 max-h-48 overflow-auto rounded-md border border-border bg-muted/40 px-3 py-2 font-mono text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">{command.command}</pre>
						</div>
					}
				</div>
				<div el={answers} class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
					<modal.close class="min-h-8 cursor-pointer rounded-(--control-radius) border border-border bg-card px-2.5 py-1 text-sm font-medium text-foreground shadow-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:min-h-7">Cancel</modal.close>
					<button type="button" onClick={() => chat.answerCommands(true)} class="dialog-primary">Approve and continue</button>
				</div>
			</modal.content>
		</modal.backdrop>
	</modal.root>
}
