import { computed, state } from '@markless/core';
import { agentChat } from '../lib/agent-chat.tsrx';
import { focusMessageBox } from '../lib/focus.ts';
import { machineIcon } from '../lib/machine.ts';
import { newThreadPath, threadListNote, threadPath, threadRows } from '../lib/t3-client.ts';
import { threadIntent } from '../lib/thread-intent.ts';
import ProjectBadge from './ProjectBadge.tsrx';
import ProviderBadge from './ProviderBadge.tsrx';
import ThreadMark from './ThreadMark.tsrx';

// Desktop: T3's sidebar (ui/sidebar.tsx, SidebarThreadRow.tsx). Below 768px on the home page: T3's phone home screen.
// `threadId` is the open thread and `projectId` the project it is in, which a new thread starts in; '' where there is none.
export default function Sidebar({ home, threadId, projectId }: { readonly home: boolean; readonly threadId: string; readonly projectId: string }) @{
	const chat = agentChat();
	let query = state('');
	const rows = computed(() => threadRows(chat.threads, chat.catalog.providers, query));
	const note = computed(() => (chat.trouble !== '' && rows.length === 0 ? '' : threadListNote(rows.length, chat.projects.length, chat.connection, query)));
	const failure = computed(() => (chat.connection === 'failed' ? chat.connectionError : chat.trouble));

	<aside
		data-sidebar
		class={home
			? 'flex min-h-svh w-full flex-col bg-phone-screen text-phone-foreground md:fixed md:inset-y-0 md:left-0 md:z-10 md:h-svh md:min-h-0 md:w-(--sidebar-width) md:border-r md:border-sidebar-border md:bg-sidebar md:text-foreground'
			: 'hidden md:fixed md:inset-y-0 md:left-0 md:z-10 md:flex md:h-svh md:w-(--sidebar-width) md:flex-col md:border-r md:border-sidebar-border md:bg-sidebar'}
	>
		<div class="sticky top-0 z-10 flex shrink-0 items-center bg-phone-header px-5 pt-3 pb-1 md:static md:h-(--workspace-topbar-height) md:bg-transparent md:px-4 md:py-0">
			<a href="/" class="text-[18px] font-extrabold text-phone-foreground md:text-sm md:font-medium md:tracking-tight md:text-foreground">agent-chat</a>
			<a href="?settings=general" aria-label="Settings" class="-me-2 ms-auto flex size-11 items-center justify-center rounded-full text-phone-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden">
				<svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0" /></svg>
			</a>
		</div>
		<div class="flex items-center gap-1 px-5 py-2 md:px-(--sidebar-content-inset) md:pt-2.5 md:pb-0">
			<label class="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] bg-phone-search px-3 text-phone-muted md:h-7 md:rounded-md md:bg-transparent md:px-2 md:py-1.5 md:text-sm md:font-medium md:text-sidebar-muted-foreground md:hover:bg-sidebar-row-hover md:focus-within:bg-sidebar-row-hover md:focus-within:ring-1 md:focus-within:ring-inset md:focus-within:ring-ring/70">
				<svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
				<span class="sr-only">Search threads</span>
				<input
					type="search"
					placeholder="Search"
					value={query}
					onInput={(event) => (query = event.currentTarget.value)}
					class="h-auto min-w-0 flex-1 bg-transparent p-0 text-base text-phone-foreground outline-none placeholder:text-phone-muted md:text-sm md:font-medium md:text-sidebar-foreground md:placeholder:text-sidebar-muted-foreground"
				/>
			</label>
			<a
				href={newThreadPath(projectId || (chat.projects[0]?.id ?? ''))}
				aria-label="New thread"
				onClick={() => focusMessageBox()}
				class="hidden size-7 shrink-0 items-center justify-center rounded-(--control-radius) text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground md:flex"
			>
				<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z" /></svg>
			</a>
		</div>
		@if (failure !== '') {
			<p role="alert" class="px-5 py-2 text-xs text-red-700 md:px-4">{failure}</p>
		}
		<ul data-list="threads" class="flex min-h-0 flex-1 flex-col overflow-y-auto pb-24 md:gap-px md:px-(--sidebar-content-inset) md:pt-2.5 md:pb-2">
			@for (const thread of rows; key thread.id) {
				<li data-thread={thread.id} class="list-none md:py-0.5">
					<a
						href={threadPath(thread.id)}
						aria-current={thread.id === threadId ? 'page' : undefined}
						data-recedes={thread.mark.recedes ? thread.mark.tone : undefined}
						attach={(card) => {
							if (thread.id === threadId) card.scrollIntoView({ block: 'nearest' });
						}}
						onPointerEnter={(event) => {
							if (event.pointerType === 'mouse') threadIntent.rest(chat.server, thread.id);
						}}
						onPointerLeave={() => threadIntent.leave(thread.id)}
						onPointerDown={() => threadIntent.press(chat.server, thread.id)}
						onClick={(event) => {
							// Its content is often here already; the page that takes over then arrives with it.
							if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) chat.openThread(thread.id);
						}}
						class="thread-card"
					>
						<ProjectBadge title={thread.projectTitle} />
						<span class="thread-project">{thread.projectTitle}</span>
						<ThreadMark id={thread.id} mark={thread.mark} time={thread.time} />
						<span class="thread-title">{thread.title}</span>
						<span class="thread-place">
							<span class="truncate md:hidden">{thread.projectTitle}</span>
							<svg class="size-3 shrink-0 md:size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={machineIcon(chat.machine)} /></svg>
							<span class="min-w-0 flex-1 truncate">{chat.environment}</span>
							@if (thread.agent !== '') {
								<span title={thread.agent} class="hidden opacity-60 md:inline-flex">
									<ProviderBadge initials={thread.initials} accent={thread.accent} large={false} />
								</span>
							}
						</span>
					</a>
					<div class="ml-5 h-px bg-phone-border md:hidden"></div>
				</li>
			}
			@if (note !== '') {
				<li role="status" data-waiting={chat.connection === 'live' ? 'false' : 'true'} class="thread-list-note">{note}</li>
			}
		</ul>
		<div class="hidden px-(--sidebar-content-inset) py-2 md:block">
			<a href="?settings=general" aria-label="Settings" title="Settings" class="flex size-8 items-center justify-center rounded-(--control-radius) text-sidebar-muted-foreground outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
				<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0" /></svg>
			</a>
		</div>
		<p class="ps-5 pe-24 pb-6 text-xs text-phone-tertiary md:px-4 md:pe-4 md:pb-3 md:text-2xs md:text-muted-foreground">
			agent-chat is an unofficial client based on the T3 Code source code, not affiliated with or endorsed by T3 Tools Inc.
		</p>
		@if (home) {
			<a
				href={newThreadPath(chat.projects[0]?.id ?? '')}
				aria-label="New thread"
				class="fixed right-5 bottom-8 flex size-14 items-center justify-center rounded-full bg-phone-primary text-white shadow-lg md:hidden"
			>
				<svg class="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z" /></svg>
			</a>
		}
	</aside>
}
