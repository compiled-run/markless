import { element, state } from '@markless/core';
import { navigate } from '@markless/router';
import { agentChat } from '../lib/agent-chat.tsrx';
import { DEV_REPLAY_MODELS, threadPath } from '../lib/t3-client.ts';

// Desktop: T3's ChatComposer frame and toolbar. Below 768px: the phone app's rounded composer (ThreadComposer.tsx).
// `projectParam` is the raw route param of the new-thread page, or '' for the first project; `inThread` sends to the open thread.
export default function Composer({ projectParam, inThread }: { readonly projectParam: string; readonly inThread: boolean }) @{
	const chat = agentChat();
	const message = element<HTMLTextAreaElement>();
	const model = element<HTMLSelectElement | undefined>();
	let draft = state('');

	<form
		class="relative mx-auto w-full max-w-(--chat-content-max-width)"
		onSubmit={async (event) => {
			event.preventDefault();
			const text = draft;
			if (inThread) {
				await chat.sendFollowUp(chat.threadId, text);
				if (chat.send === 'sent') draft = '';
				return;
			}
			await chat.startThread(projectParam || (chat.projects[0]?.id ?? ''), model?.value ?? DEV_REPLAY_MODELS[0], text);
			if (chat.send === 'sent') navigate(threadPath(chat.sentThreadId));
		}}
	>
		<div class="flex items-end rounded-[27px] border border-phone-composer-border bg-phone-composer py-0.5 backdrop-blur-md md:block md:rounded-2xl md:border-black/8 md:bg-card md:py-0 md:shadow-composer md:backdrop-blur-none">
			<div class="relative min-w-0 flex-1 py-2.5 ps-4 pe-1 md:px-4 md:pt-4 md:pb-2">
				<label for={message} class="sr-only">Message</label>
				<textarea
					el={message}
					name="message"
					rows={1}
					placeholder="Ask anything"
					value={draft}
					onInput={(event) => (draft = event.currentTarget.value)}
					onKeyDown={(event) => {
						// T3's composer: Enter sends, Shift+Enter starts a new line, and Enter that confirms an IME composition does neither.
						if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
						event.preventDefault();
						if (chat.connection === 'live' && chat.send !== 'sending' && draft.trim() !== '') event.currentTarget.form?.requestSubmit();
					}}
					class="-m-1 block max-h-52 min-h-7 w-full md:min-h-12 resize-none bg-transparent p-1 text-base leading-relaxed text-phone-foreground placeholder:text-phone-muted focus:outline-none md:text-sm md:text-foreground md:placeholder:text-placeholder"
				/>
			</div>
			<div class="flex shrink-0 flex-nowrap items-center gap-1 pe-[7px] pb-[7px] md:min-w-0 md:gap-2 md:px-2 md:pb-2">
				@if (!inThread) {
					<label class="relative flex min-w-0 items-center">
						<span class="sr-only">Replay model</span>
						<select
							el={model}
							name="model"
							class="h-7 min-w-0 cursor-pointer appearance-none rounded-(--control-radius) bg-transparent px-2 text-sm font-medium text-phone-muted outline-none hover:bg-accent md:text-foreground/80 md:hover:text-foreground"
						>
							@for (const name of DEV_REPLAY_MODELS; key name) {
								<option value={name}>{name}</option>
							}
						</select>
					</label>
				}
				<span class="hidden flex-1 md:block"></span>
				<button
					type="submit"
					aria-label="Send"
					disabled={chat.connection !== 'live' || chat.send === 'sending' || draft.trim() === ''}
					class="relative flex size-[30px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-phone-primary text-white transition-all duration-150 disabled:cursor-default disabled:bg-foreground/12 disabled:text-muted-foreground md:size-8 md:bg-message-action md:shadow-xs md:hover:scale-105 md:hover:bg-message-action-hover md:disabled:bg-foreground/12 md:disabled:hover:scale-100"
				>
					<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M7 11.5V2.5M7 2.5L3 6.5M7 2.5L11 6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
				</button>
			</div>
		</div>
		@if (chat.sendError) {
			<p role="alert" class="mt-2 px-2 text-sm text-red-700">{chat.sendError}</p>
		}
	</form>
}
