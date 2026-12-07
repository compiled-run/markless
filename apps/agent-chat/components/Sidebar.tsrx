import { state } from '@markless/core';
import { agentChat } from '../lib/agent-chat.tsrx';
import { newThreadPath, threadPath, threadsByProject } from '../lib/t3-client.ts';

// Desktop: T3's sidebar (ui/sidebar.tsx, SidebarThreadRow.tsx). Below 768px on the home page: T3's phone home screen.
export default function Sidebar({ home }: { readonly home: boolean }) @{
	const chat = agentChat();
	let query = state('');

	<aside
		data-sidebar
		class={home
			? 'flex min-h-svh w-full flex-col bg-phone-screen text-phone-foreground md:fixed md:inset-y-0 md:left-0 md:z-10 md:h-svh md:min-h-0 md:w-(--sidebar-width) md:border-r md:border-sidebar-border md:bg-sidebar md:text-foreground'
			: 'hidden md:fixed md:inset-y-0 md:left-0 md:z-10 md:flex md:h-svh md:w-(--sidebar-width) md:flex-col md:border-r md:border-sidebar-border md:bg-sidebar'}
	>
		<div class="sticky top-0 z-10 flex shrink-0 items-center bg-phone-header px-5 pt-3 pb-1 md:static md:h-(--workspace-topbar-height) md:bg-transparent md:px-4 md:py-0">
			<a href="/" class="text-[18px] font-extrabold text-phone-foreground md:text-sm md:font-medium md:tracking-tight md:text-foreground">agent-chat</a>
		</div>
		<div class="flex items-center gap-1 px-5 py-2 md:px-(--sidebar-content-inset) md:py-0">
			<label class="flex h-9 min-w-0 items-center gap-2 rounded-[10px] bg-phone-search px-3 text-phone-muted md:h-8 md:rounded-md md:bg-transparent md:px-2 md:py-1.5 md:text-sm md:font-medium md:text-sidebar-muted-foreground md:hover:bg-sidebar-row-hover md:focus-within:bg-sidebar-row-hover md:focus-within:ring-1 md:focus-within:ring-inset md:focus-within:ring-ring/70">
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
				href={newThreadPath(chat.projects[0]?.id ?? '')}
				aria-label="New thread"
				class="hidden size-8 shrink-0 items-center justify-center rounded-(--control-radius) text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground md:flex"
			>
				<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z" /></svg>
			</a>
		</div>
		<ul data-list="threads" class="flex min-h-0 flex-1 flex-col overflow-y-auto pb-24 md:gap-px md:px-(--sidebar-content-inset) md:pt-1 md:pb-2">
			@for (const group of threadsByProject(chat.projects, chat.threads, query); key group.project.id) {
				<li data-project={group.project.id} class="list-none">
					<p data-project-label class="px-5 pt-4 pb-1 text-[13px] font-semibold text-phone-tertiary uppercase md:px-(--sidebar-row-content-inset) md:pt-2 md:text-xs md:font-medium md:text-sidebar-muted-foreground md:normal-case">{group.project.title}</p>
					<ul class="flex flex-col md:gap-px">
						@for (const thread of group.threads; key thread.id) {
							<li data-thread={thread.id} class="list-none md:py-0.5">
								<a
									href={threadPath(thread.id)}
									aria-current={thread.id === chat.threadId ? 'page' : undefined}
									class="grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-5 py-2.5 active:bg-phone-row-hover md:grid-cols-[16px_minmax(0,1fr)_auto] md:gap-x-1.5 md:rounded-md md:px-(--sidebar-row-content-inset) md:py-(--sidebar-content-inset) md:hover:bg-sidebar-row-hover md:aria-[current=page]:bg-sidebar-row-active md:aria-[current=page]:ring-1 md:aria-[current=page]:ring-inset md:aria-[current=page]:ring-sidebar-border/70"
								>
									<span class="col-start-1 row-start-1 flex size-5 items-center justify-center rounded-[4px] bg-fuchsia-100 text-[8px] font-semibold text-fuchsia-700 md:size-4">{thread.projectBadge}</span>
									<span class="col-start-2 row-start-1 line-clamp-2 text-base leading-[23px] font-medium text-phone-foreground md:col-span-2 md:truncate md:text-sm md:leading-5 md:text-foreground">{thread.title}</span>
									<span class="col-start-3 row-start-1 text-[13px] text-phone-tertiary tabular-nums md:text-xs md:text-secondary-label">{thread.ago}</span>
									<span class="col-span-2 col-start-2 row-start-2 truncate text-[13px] text-phone-tertiary md:text-xs md:text-secondary-label">{thread.environment}</span>
								</a>
								<div class="ml-5 h-px bg-phone-border md:hidden"></div>
							</li>
						}
					</ul>
				</li>
			}
		</ul>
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
