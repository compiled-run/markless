import { element, state } from '@markless/core';
import { isMacPlatform } from '@t3tools/shared/keybindings';
import { menu } from '@markless/ui';
import { agentChat } from '../lib/agent-chat.tsrx';
import { terminalDesk } from '../lib/terminal-desk.ts';
import { terminals } from '../lib/terminals.tsrx';

const BUTTON = 'flex size-6 cursor-pointer items-center justify-center rounded-md text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-64';
const NOT_SEARCHED = { at: 0, total: 0 };

// One terminal with its right-click menu and its search.
export default function TerminalPane({ id, label, isActive, mayOperate }: { readonly id: string; readonly label: string; readonly isActive: boolean; readonly mayOperate: boolean }) @{
	const drawer = terminals();
	const chat = agentChat();
	const box = state({ picked: '', find: 'closed' as 'open' | 'closed', query: '', count: NOT_SEARCHED, isMac: false });
	const findField = element<HTMLInputElement | undefined>();

	<div
		role="group"
		aria-label={label}
		data-active={isActive ? 'true' : 'false'}
		class="terminal-pane relative min-h-0 min-w-0"
		attach={() => {
			box.isMac = isMacPlatform(navigator.platform);
		}}
		onKeyDown={(event) => {
			// Spelled out: behind a helper the browser's default is stopped for every key typed in here.
			if (event.isComposing || event.altKey || (event.key !== 'f' && event.key !== 'F') || (box.isMac && (!event.metaKey || event.ctrlKey || event.shiftKey)) || (!box.isMac && (!event.ctrlKey || !event.shiftKey || event.metaKey))) return;
			event.preventDefault();
			if (box.find === 'open') findField?.select();
			box.find = 'open';
		}}
	>
		<menu.root
			class="contents"
			onOpenChange={(open: boolean) => {
				if (open) box.picked = terminalDesk()?.view(id)?.selection()?.raw ?? '';
			}}
			onChange={(value: string) => {
				const view = terminalDesk()?.view(id);
				if (value === 'quote') {
					if (chat.question === null) drawer.quote(id, box.picked);
					else drawer.refuseQuote();
					return;
				}
				if (value === 'copy') void view?.copy();
				else if (value === 'paste') void view?.paste();
				else if (value === 'all') view?.selectAll();
				else view?.toLatest();
				view?.focus();
			}}
		>
			<menu.contextarea class="size-full">
				<div class="size-full" attach={(node) => drawer.place(node, id)}></div>
			</menu.contextarea>
			<menu.content aria-label="Terminal" class="diff-menu z-50 min-w-40 rounded-lg border border-border bg-card p-1 text-sm shadow-menu">
				<menu.item value="quote" disabled={box.picked === ''} class="diff-menu-item">Add to chat</menu.item>
				<menu.item value="copy" disabled={box.picked === ''} class="diff-menu-item">Copy</menu.item>
				<menu.item value="paste" disabled={!mayOperate} class="diff-menu-item">Paste</menu.item>
				<menu.item value="all" class="diff-menu-item">Select all</menu.item>
				<menu.item value="latest" class="diff-menu-item">Jump to latest</menu.item>
			</menu.content>
		</menu.root>
		@if (box.find === 'open') {
			<div
				role="search"
				aria-label="Find in terminal"
				class="absolute end-2 top-2 z-40 flex h-9 w-[min(22rem,calc(100%-1.5rem))] items-center gap-0.5 rounded-lg border border-border bg-card ps-3 pe-1.5 text-sm shadow-menu"
				onKeyDown={(event) => {
					if (event.isComposing || event.key !== 'Escape') return;
					event.preventDefault();
					terminalDesk()?.view(id)?.endFind();
					box.find = 'closed';
					box.query = '';
					box.count = NOT_SEARCHED;
					terminalDesk()?.view(id)?.focus();
				}}
			>
				<input
					type="search"
					el={findField}
					aria-label="Find in terminal"
					placeholder="Find in terminal"
					maxlength={200}
					spellcheck={false}
					autocomplete="off"
					value={box.query}
					attach={(node) => node.focus({ preventScroll: true })}
					onInput={(event) => {
						box.query = event.currentTarget.value;
						box.count = terminalDesk()?.view(id)?.find(box.query) ?? NOT_SEARCHED;
					}}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' || event.isComposing) return;
						event.preventDefault();
						box.count = terminalDesk()?.view(id)?.findNext(!event.shiftKey) ?? NOT_SEARCHED;
					}}
					class="min-w-0 flex-1 bg-transparent outline-none [&::-webkit-search-cancel-button]:hidden"
				/>
				<span aria-live="polite" class={`min-w-10 text-center text-xs tabular-nums ${box.query !== '' && box.count.total === 0 ? 'text-destructive' : 'text-muted-foreground'}`}>{box.query === '' ? '' : `${box.count.at}/${box.count.total}`}</span>
				<button type="button" aria-label="Previous match" disabled={box.count.total === 0} onClick={() => { box.count = terminalDesk()?.view(id)?.findNext(false) ?? NOT_SEARCHED; }} class={BUTTON}>
					<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6" /></svg>
				</button>
				<button type="button" aria-label="Next match" disabled={box.count.total === 0} onClick={() => { box.count = terminalDesk()?.view(id)?.findNext(true) ?? NOT_SEARCHED; }} class={BUTTON}>
					<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
				</button>
				<button
					type="button"
					aria-label="Close find"
					onClick={() => {
						terminalDesk()?.view(id)?.endFind();
						box.find = 'closed';
						box.query = '';
						box.count = NOT_SEARCHED;
						terminalDesk()?.view(id)?.focus();
					}}
					class={BUTTON}
				>
					<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
				</button>
			</div>
		}
	</div>
}
