import { state } from '@markless/core';
import { agentChat } from '../lib/agent-chat.tsrx';
import { later } from '../lib/later.ts';

// How long a picked answer stays in view before the next question takes its place, as in T3.
const PICKED_IN_VIEW = 200;

// T3's ComposerPendingUserInputPanel: one question at a time, attached to the top of the composer.
export default function QuestionPanel() @{
	const chat = agentChat();
	let hiddenQuestion = state('');

	function pick(value: string) {
		if (chat.response === 'sending') return;
		chat.pickOption(value);
		if (!chat.question?.multiSelect) later('next-question', PICKED_IN_VIEW, () => chat.nextQuestion());
	}

	<section
		aria-label="Question from the agent"
		data-question={chat.question?.questionId}
		class="mx-auto -mb-px w-[calc(100%-2rem)] rounded-t-2xl border border-b-0 border-black/8 bg-card p-1 text-xs/4 shadow-composer"
		onDocumentKeyDown={(event) => {
			const step = chat.question;
			// Workaround: with an event.defaultPrevented guard, a handler that also calls preventDefault never runs.
			if (!step || event.repeat || hiddenQuestion === step.questionId) return;
			const target = event.target;
			const inAnswerBox = target instanceof HTMLTextAreaElement && target.name === 'message';
			let digit = '';
			if (inAnswerBox) {
				// A bare digit types here, so a modifier picks: Option, or Control on a Mac.
				const mac = /Mac|iP/.test(navigator.platform);
				const modified = event.altKey ? !event.ctrlKey : event.ctrlKey && mac;
				if (!modified || event.metaKey || event.shiftKey) return;
				if (event.altKey && mac && /^[!-/:-~]$/.test(event.key)) return;
				digit = /^Digit([1-9])$/.exec(event.code)?.[1] ?? '';
			} else {
				if (event.metaKey || event.ctrlKey || event.altKey) return;
				if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
				digit = event.key;
			}
			const option = digit === '' ? undefined : step.options.find((each) => each.digit === digit);
			if (!option) return;
			event.preventDefault();
			pick(option.value);
		}}
	>
		<div class="flex min-h-7 items-center gap-1 md:min-h-6">
			<button
				type="button"
				aria-expanded={hiddenQuestion === chat.question?.questionId ? 'false' : 'true'}
				title={hiddenQuestion === chat.question?.questionId ? 'Show the question and its options' : 'Hide the question and its options'}
				onClick={() => (hiddenQuestion = hiddenQuestion === chat.question?.questionId ? '' : (chat.question?.questionId ?? ''))}
				class="group flex min-w-0 flex-1 cursor-pointer items-center gap-1 rounded-xl px-4 py-1.5 text-start hover:bg-foreground/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
			>
				<span class="min-w-0 flex-1 truncate text-muted-foreground">{chat.question?.header}{hiddenQuestion === chat.question?.questionId ? ` · ${chat.question?.text}` : ''}</span>
				<span class="font-medium text-muted-foreground tabular-nums">{(chat.question?.count ?? 0) > 1 ? `${chat.question?.number}/${chat.question?.count}` : ''}</span>
				<svg class="size-3.5 shrink-0 text-muted-foreground group-aria-[expanded=false]:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
			</button>
			@if (chat.question?.dismissible) {
				<button
					type="button"
					aria-label="Dismiss question without answering"
					title="Dismiss question without answering"
					disabled={chat.response === 'sending'}
					onClick={() => chat.dismissQuestion()}
					class="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-64 md:size-6"
				>
					<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
				</button>
			}
		</div>
		@if (hiddenQuestion !== chat.question?.questionId) {
			<div class="max-h-[min(24rem,40dvh)] min-w-0 overflow-y-auto ps-5.5 pe-4 pb-2 [overflow-wrap:anywhere]">
				<p class="pt-0.5 text-sm leading-relaxed whitespace-pre-wrap text-foreground/85">{chat.question?.text}</p>
				<div role="group" aria-label={chat.question?.text} class="-ms-1.5 mt-1.5">
					@for (const option of chat.question?.options ?? []; key option.value) {
						<button
							type="button"
							aria-pressed={option.selected ? 'true' : 'false'}
							disabled={chat.response === 'sending' || !chat.question?.answerable}
							onClick={() => pick(option.value)}
							class="group flex w-full cursor-pointer items-start gap-2.5 rounded-md bg-transparent py-1.5 ps-1.5 text-start text-foreground/70 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-1 focus-visible:ring-primary/25 focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:text-foreground"
						>
							<span class="flex h-5 shrink-0 items-center" aria-hidden="true">
								<span data-many={chat.question?.multiSelect ? 'true' : 'false'} class="flex size-4 items-center justify-center rounded-full border border-foreground/55 bg-background text-transparent group-aria-pressed:border-primary group-aria-pressed:bg-primary group-aria-pressed:text-primary-foreground data-[many=true]:rounded-sm">
									<span class="size-1.5 rounded-full bg-current"></span>
								</span>
							</span>
							<span class="flex min-w-0 flex-1 flex-col gap-0.5">
								<span class="text-sm font-medium">{option.label}</span>
								<span class="text-2xs text-secondary-label empty:hidden">{option.description}</span>
							</span>
							<span class="flex h-5 min-w-6 shrink-0 items-center justify-end">
								<kbd class="rounded-sm bg-muted px-1 font-sans text-2xs text-muted-foreground empty:hidden">{option.digit}</kbd>
							</span>
						</button>
					}
				</div>
			</div>
		}
	</section>
}
