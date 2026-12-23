import { computed, element } from '@markless/core';
import { DEFAULT_RUNTIME_MODE } from '@t3tools/contracts';
import { navigate } from '@markless/router';
import { agentChat } from '../lib/agent-chat.tsrx';
import { threadPath } from '../lib/t3-client.ts';
import { accessOf } from '../lib/access-modes.ts';
import { closedMenu } from '../lib/menu-close.ts';
import { chosenModel, pickedModel } from '../lib/models.ts';
import { draftOf } from '../lib/requests.ts';
import AccessPicker from './AccessPicker.tsrx';
import ModelPicker from './ModelPicker.tsrx';
import QuestionPanel from './QuestionPanel.tsrx';

// Desktop: T3's ChatComposer frame and toolbar. Below 768px: the phone app's rounded composer (ThreadComposer.tsx).
// `projectParam` is the raw route param of the new-thread page, or '' for the first project; `inThread` sends to the open thread.
export default function Composer({ projectParam, inThread }: { readonly projectParam: string; readonly inThread: boolean }) @{
	const chat = agentChat();
	const message = element<HTMLTextAreaElement>();
	const draftKey = computed(() => (inThread ? chat.threadId : `new:${projectParam}`));
	const question = computed(() => (inThread ? chat.question : null));
	const text = computed(() => (question ? question.typed : draftOf(chat.drafts, draftKey)));
	const access = computed(() => accessOf(chat.pickedAccess, draftKey, inThread ? chat.threadAccess : ''));
	const model = computed(() => chosenModel(chat.pickedModels, draftKey, inThread ? chat.threadModel : null, chat.catalog));
	const lockedTo = computed(() => (inThread ? (chat.catalog.providers.find((provider) => provider.id === chat.threadModel?.instanceId)?.driver ?? '') : ''));
	const sendable = computed(() => model !== null && chat.connection === 'live' && chat.send !== 'sending' && text.trim() !== '');
	const showStop = computed(() => inThread && chat.stoppable && (question !== null || text.trim() === ''));

	<form
		class="relative mx-auto w-full max-w-(--chat-content-max-width)"
		onSubmit={async (event) => {
			event.preventDefault();
			if (question) {
				chat.nextQuestion();
				return;
			}
			const key = draftKey;
			const sent = text;
			if (inThread) await chat.sendFollowUp(chat.threadId, sent, access, pickedModel(chat.pickedModels, key));
			else if (model) await chat.startThread(projectParam || (chat.projects[0]?.id ?? ''), model, sent, access);
			if (chat.send !== 'sent') return;
			chat.writeDraft(key, '');
			if (!inThread) navigate(threadPath(chat.sentThreadId));
		}}
		onDocumentKeyDown={(event) => {
			if (event.key !== 'Escape' || event.repeat || !inThread || !chat.stoppable) return;
			// Workaround for event.defaultPrevented, which here also reports this handler's own preventDefault: an open menu keeps its Escape.
			const target = event.target;
			if (closedMenu(event) || document.querySelector(':popover-open')) return;
			const editing = target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
			if (editing && (target !== message || text !== '')) return;
			event.preventDefault();
			void chat.stopRun();
		}}
	>
		@if (question) {
			<QuestionPanel />
		}
		<div class="flex items-end rounded-[27px] border border-phone-composer-border bg-phone-composer py-0.5 backdrop-blur-md md:block md:rounded-2xl md:border-black/8 md:bg-card md:py-0 md:shadow-composer md:backdrop-blur-none">
			<div class="relative min-w-0 flex-1 py-2.5 ps-4 pe-1 md:px-4 md:pt-4 md:pb-2">
				<label for={message} class="sr-only">Message</label>
				<textarea
					el={message}
					name="message"
					rows={1}
					placeholder={question?.placeholder ?? 'Ask anything'}
					readonly={question?.choiceOnly ?? false}
					value={text}
					onInput={(event) => {
						if (question) chat.typeAnswer(event.currentTarget.value);
						else chat.writeDraft(draftKey, event.currentTarget.value);
					}}
					onKeyDown={(event) => {
						// T3's composer: Enter sends, Shift+Enter starts a new line, and Enter that confirms an IME composition does neither.
						if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
						event.preventDefault();
						if (question ? question.canAdvance : sendable) event.currentTarget.form?.requestSubmit();
					}}
					class="-m-1 block max-h-52 min-h-7 w-full md:min-h-12 resize-none bg-transparent p-1 text-base leading-relaxed text-phone-foreground placeholder:text-phone-muted focus:outline-none md:text-sm md:text-foreground md:placeholder:text-placeholder"
				/>
			</div>
			<div class="flex shrink-0 flex-nowrap items-center gap-1 pe-[7px] pb-[7px] md:min-w-0 md:gap-2 md:px-2 md:pb-2">
				<ModelPicker
					catalog={chat.catalog}
					choice={model}
					lockedTo={lockedTo}
					access={access}
					onAccess={(mode) => chat.pickAccess(draftKey, mode)}
					onOpen={() => chat.modelsOpened()}
					onPick={(choice) => chat.pickModel(draftKey, choice)}
					onStar={(key) => chat.star(key)}
				/>
				@if (access !== DEFAULT_RUNTIME_MODE) {
					<AccessPicker mode={access} onPick={(mode) => chat.pickAccess(draftKey, mode)} />
				}
				<span class="hidden flex-1 md:block"></span>
				@if (question) {
					<>
						@if (question.number > 1) {
							<button
								type="button"
								disabled={chat.response === 'sending'}
								onClick={() => chat.previousQuestion()}
								class="h-8 shrink-0 cursor-pointer rounded-(--control-radius) border border-border bg-card px-3 text-sm font-medium text-foreground hover:bg-accent disabled:opacity-64 md:h-7"
							>Previous</button>
						}
						<button
							type="submit"
							disabled={chat.connection !== 'live' || chat.response === 'sending' || !question.answerable || !question.canAdvance}
							class="h-8 shrink-0 cursor-pointer rounded-full bg-message-action px-4 text-sm font-medium whitespace-nowrap text-white shadow-xs hover:bg-message-action-hover disabled:pointer-events-none disabled:opacity-64 md:h-7"
						>{chat.response === 'sending' ? 'Submitting...' : question.submitLabel}</button>
					</>
				} @else if (!showStop) {
					<button
						type="submit"
						aria-label="Send"
						disabled={!sendable}
						class="relative flex size-[30px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-phone-primary text-white transition-all duration-150 disabled:cursor-default disabled:bg-foreground/12 disabled:text-muted-foreground md:size-8 md:bg-message-action md:shadow-xs md:hover:scale-105 md:hover:bg-message-action-hover md:disabled:bg-foreground/12 md:disabled:hover:scale-100"
					>
						<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M7 11.5V2.5M7 2.5L3 6.5M7 2.5L11 6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
					</button>
				}
				@if (showStop) {
					<button
						type="button"
						aria-label={chat.stop === 'stopping' ? 'Stopping' : 'Stop generation'}
						title={chat.stop === 'stopping' ? 'Stopping…' : 'Interrupt (Esc)'}
						disabled={chat.stop === 'stopping'}
						onClick={() => chat.stopRun()}
						class="flex size-[30px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-destructive/90 text-white shadow-xs transition-colors duration-150 hover:bg-destructive disabled:cursor-default disabled:opacity-64 md:size-8"
					>
						<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><rect x="2" y="2" width="8" height="8" rx="1.5" /></svg>
					</button>
				}
			</div>
		</div>
		@if (chat.sendError || chat.threadError) {
			<p role="alert" class="mt-2 px-2 text-sm text-red-700">{chat.sendError || chat.threadError}</p>
		}
	</form>
}
