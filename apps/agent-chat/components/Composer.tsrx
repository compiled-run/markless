import { computed, element } from '@markless/core';
import { DEFAULT_RUNTIME_MODE } from '@t3tools/contracts';
import { navigate } from '@markless/router';
import SetupIcon from './SetupIcon.tsrx';
import { agentChat } from '../lib/agent-chat.tsrx';
import { newThreadPath, threadPath } from '../lib/t3-client.ts';
import { accessOf } from '../lib/access-modes.ts';
import { watchMessageBox } from '../lib/focus.ts';
import { escapeIsTaken, watchEscape } from '../lib/escape.ts';
import { cloning } from '../lib/cloning.tsrx';
import { commentsOf, diffPanel } from '../lib/diff-panel.tsrx';
import { commentLabel } from '../lib/line-comments.ts';
import { chosenModel, pickedModel } from '../lib/models.ts';
import { needsModifier } from '../lib/send-key.ts';
import { preferences } from '../lib/preferences.tsrx';
import { draftOf } from '../lib/requests.ts';
import { quoteLabel } from '../lib/terminal-quotes.ts';
import { quotesOf, terminals } from '../lib/terminals.tsrx';
import AccessPicker from './AccessPicker.tsrx';
import ModelPicker from './ModelPicker.tsrx';
import QuestionPanel from './QuestionPanel.tsrx';

// Desktop: T3's ChatComposer frame and toolbar. Below 768px: the phone app's rounded composer (ThreadComposer.tsx).
// `projectParam` is the raw route param of the new-thread page, or '' for the first project; `inThread` sends to the open thread.
export default function Composer({ projectParam, inThread }: { readonly projectParam: string; readonly inThread: boolean }) @{
	const chat = agentChat();
	const diff = diffPanel();
	const drawer = terminals();
	const prefs = preferences();
	const clone = cloning();
	const message = element<HTMLTextAreaElement>();
	const draftKey = computed(() => (inThread ? chat.threadId : `new:${projectParam}`));
	const question = computed(() => (inThread ? chat.question : null));
	const text = computed(() => (question ? question.typed : draftOf(chat.drafts, draftKey)));
	const access = computed(() => accessOf(chat.pickedAccess, draftKey, inThread ? chat.threadAccess : ''));
	const model = computed(() => chosenModel(chat.pickedModels, draftKey, inThread ? chat.threadModel : null, chat.catalog));
	const lockedTo = computed(() => (inThread ? (chat.catalog.providers.find((provider) => provider.id === chat.threadModel?.instanceId)?.driver ?? '') : ''));
	const comments = computed(() => (inThread ? commentsOf(diff.comments, chat.threadId) : []));
	const quotes = computed(() => (inThread ? quotesOf(drawer.quotes, chat.threadId) : []));
	const extras = computed(() => comments.length + quotes.length);
	const isCloning = computed(() => !inThread && clone.view.phase !== 'none');
	const sendable = computed(() => !isCloning && model !== null && chat.connection === 'live' && chat.send !== 'sending' && (text.trim() !== '' || extras > 0));
	const asksModifier = computed(() => needsModifier(prefs.sendKey, text));
	const showStop = computed(() => inThread && chat.stoppable && (question !== null || (text.trim() === '' && extras === 0)));

	<form
		class="conversation-column relative mx-auto w-full max-w-(--chat-content-max-width)"
		attach={() => watchEscape()}
		onSubmit={async (event) => {
			event.preventDefault();
			if (question) {
				chat.nextQuestion();
				return;
			}
			const key = draftKey;
			const sent = text;
			if (inThread) {
				const carried = comments;
				const quoted = quotes;
				const sending = chat.sendFollowUp({ threadId: key, text: sent, access, model: pickedModel(chat.pickedModels, key), comments: carried, quotes: quoted });
				// The conversation shows the message from here on; what the server refuses comes back.
				chat.writeDraft(key, '');
				diff.setComments(key, []);
				drawer.setQuotes(key, []);
				await sending;
				if (chat.send !== 'failed') return;
				if (draftOf(chat.drafts, key) === '') chat.writeDraft(key, sent);
				if (commentsOf(diff.comments, key).length === 0) diff.setComments(key, carried);
				if (quotesOf(drawer.quotes, key).length === 0) drawer.setQuotes(key, quoted);
				return;
			}
			if (!model) return;
			const project = projectParam || chat.homeProject;
			await chat.startThread(project, model, sent, access);
			const begun = chat.sentThreadId;
			if (begun === '') return;
			chat.writeDraft(key, '');
			navigate(threadPath(begun));
			await chat.threadStarted(project);
			if (chat.send !== 'failed') return;
			if (draftOf(chat.drafts, key) === '') chat.writeDraft(key, sent);
			if (chat.threadId === begun) navigate(projectParam === '' ? '/' : newThreadPath(projectParam));
		}}
		onDocumentKeyDown={(event) => {
			if (event.key !== 'Escape' || event.repeat || !inThread || !chat.stoppable) return;
			// Workaround for event.defaultPrevented, which here also reports this handler's own preventDefault: an open menu keeps its Escape.
			const target = event.target;
			if (escapeIsTaken(event.timeStamp)) return;
			const editing = target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
			if (editing && (target !== message || text !== '')) return;
			event.preventDefault();
			void chat.stopRun();
		}}
	>
		@if (question) {
			<QuestionPanel />
		}
		<div class="flex items-end rounded-[27px] border border-phone-composer-border bg-phone-composer py-0.5 md:block md:rounded-2xl md:border-black/8 md:bg-card md:py-0 md:shadow-composer">
			@if (comments.length > 0) {
				<ul aria-label="Comments on changes" class="m-0 flex list-none flex-wrap gap-1.5 px-4 pt-3 md:px-4">
					@for (const comment of comments; key comment.id) {
						<li title={comment.text} class="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-muted py-0.5 ps-2 pe-1 text-xs">
							<span class="truncate">{commentLabel(comment)}</span>
							<button type="button" aria-label={`Remove comment on ${commentLabel(comment)}`} onClick={() => diff.removeComment(chat.threadId, comment.id)} class="flex size-4 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground">
								<svg class="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
							</button>
						</li>
					}
				</ul>
			}
			@if (quotes.length > 0) {
				<ul aria-label="Lines from terminals" class="m-0 flex list-none flex-wrap gap-1.5 px-4 pt-3 md:px-4">
					@for (const quote of quotes; key quote.id) {
						<li title={quote.text} class="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-muted py-0.5 ps-2 pe-1 text-xs">
							<span class="truncate">{quoteLabel(quote)}</span>
							<button type="button" aria-label={`Remove ${quoteLabel(quote)}`} onClick={() => drawer.removeQuote(chat.threadId, quote.id)} class="flex size-4 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground">
								<svg class="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
							</button>
						</li>
					}
				</ul>
			}
			<div class="relative min-w-0 flex-1 py-2.5 ps-4 pe-1 md:px-4 md:pt-4 md:pb-2">
				<label for={message} class="sr-only">Message</label>
				<textarea
					el={message}
					attach={(node) => watchMessageBox(node)}
					name="message"
					rows={1}
					placeholder={question?.placeholder ?? 'Ask anything...'}
					readonly={question?.choiceOnly ?? false}
					value={text}
					onInput={(event) => {
						if (question) chat.typeAnswer(event.currentTarget.value);
						else chat.writeDraft(draftKey, event.currentTarget.value);
					}}
					onKeyDown={(event) => {
						// T3's composer: Enter sends, Shift+Enter starts a new line, and Enter that confirms an IME composition does neither.
						if (event.key !== 'Enter' || event.shiftKey || event.isComposing || (asksModifier && !event.metaKey && !event.ctrlKey)) return;
						event.preventDefault();
						if (question ? question.canAdvance : sendable) event.currentTarget.form?.requestSubmit();
					}}
					class="-m-1 block max-h-52 min-h-7 w-full md:min-h-13.5 resize-none bg-transparent p-1 text-base leading-relaxed text-phone-foreground placeholder:text-phone-muted focus:outline-none md:text-sm md:text-foreground md:placeholder:text-placeholder"
				/>
			</div>
			<div class="flex shrink-0 flex-nowrap items-center gap-1 pe-[7px] pb-[7px] md:min-w-0 md:gap-2 md:px-2 md:pb-2">
				@if (inThread && access !== DEFAULT_RUNTIME_MODE) {
					<AccessPicker mode={access} onPick={(mode) => chat.pickAccess(draftKey, mode)} />
				}
				<span class="hidden flex-1 md:block"></span>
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
						aria-label={chat.send === 'sending' ? 'Submitting message' : 'Send'}
						aria-busy={chat.send === 'sending' ? 'true' : undefined}
						disabled={!sendable}
						class="relative flex size-[30px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-phone-primary text-white transition-all duration-150 disabled:cursor-default disabled:bg-foreground/12 disabled:text-muted-foreground md:size-8 md:bg-message-action md:shadow-xs md:hover:scale-105 md:hover:bg-message-action-hover md:disabled:bg-foreground/12 md:disabled:hover:scale-100"
					>
						@if (chat.send === 'sending') {
							<SetupIcon status="running" />
						} @else {
							<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M7 11.5V2.5M7 2.5L3 6.5M7 2.5L11 6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
						}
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
	</form>
}
