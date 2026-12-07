import type { PageProps } from '@markless/router';
import Composer from '../../components/Composer.tsrx';
import Sidebar from '../../components/Sidebar.tsrx';
import Timeline from '../../components/Timeline.tsrx';
import { agentChat } from '../../lib/agent-chat.tsrx';
import { projectTitle } from '../../lib/t3-client.ts';

export default function Thread({ params, url }: PageProps<{ threadId: string }>) @{
	const chat = agentChat();

	<div data-connection={chat.connection} attach={() => { chat.connectShell(url.origin); chat.openThread(params.threadId); }} onIdle={() => {}}>
		<Sidebar home={false} />
		<main class="flex min-h-svh flex-col bg-phone-screen md:bg-background md:pl-(--sidebar-width)">
			<header class="sticky top-0 z-10 grid h-11 shrink-0 grid-cols-[44px_minmax(0,1fr)_44px] items-center bg-phone-header md:hidden">
				<a href="/" aria-label="Back" class="flex size-11 items-center justify-center text-phone-foreground">
					<svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
				</a>
				<div class="min-w-0 text-center">
					<h1 class="truncate text-[16px] leading-5 font-semibold text-phone-foreground">{chat.threadTitle || 'Thread'}</h1>
					<p class="truncate text-[12px] leading-4 text-phone-muted">{projectTitle(chat.projects, chat.threadProjectId)}</p>
				</div>
			</header>
			<header class="sticky top-0 z-10 hidden h-(--workspace-topbar-height) shrink-0 items-center bg-background px-5 text-sm md:flex">
				<ol class="m-0 flex min-w-0 list-none items-center gap-3 p-0">
					<li class="shrink-0 font-medium text-muted-foreground">{projectTitle(chat.projects, chat.threadProjectId)}</li>
					<li aria-hidden="true" class="text-icon-muted">/</li>
					<li aria-current="page" class="min-w-0 truncate font-medium text-foreground">{chat.threadTitle || 'Thread'}</li>
				</ol>
			</header>
			<Timeline />
			<div class="pointer-events-none fixed inset-x-0 bottom-0 z-20 bg-linear-to-b from-phone-screen/0 via-phone-screen/60 to-phone-screen/90 px-3 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+6px)] md:left-(--sidebar-width) md:from-background/0 md:via-background/80 md:to-background md:px-12 md:pb-4">
				<div class="pointer-events-auto">
					<Composer projectParam="" inThread={true} />
				</div>
			</div>
		</main>
	</div>
}
