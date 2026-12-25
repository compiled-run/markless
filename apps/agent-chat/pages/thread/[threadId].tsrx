import { computed, element, state } from '@markless/core';
import type { PageProps } from '@markless/router';
import { isMacPlatform } from '@t3tools/shared/keybindings';
import CloseTerminalDialog from '../../components/CloseTerminalDialog.tsrx';
import CommitDialog from '../../components/CommitDialog.tsrx';
import Composer from '../../components/Composer.tsrx';
import DefaultBranchDialog from '../../components/DefaultBranchDialog.tsrx';
import DiffPanel from '../../components/DiffPanel.tsrx';
import Messages from '../../components/Messages.tsrx';
import ProblemBar from '../../components/ProblemBar.tsrx';
import ProjectBadge from '../../components/ProjectBadge.tsrx';
import PublishDialog from '../../components/PublishDialog.tsrx';
import SettingsWindow from '../../components/SettingsWindow.tsrx';
import Sidebar from '../../components/Sidebar.tsrx';
import TerminalDrawer from '../../components/TerminalDrawer.tsrx';
import ThreadDetails from '../../components/ThreadDetails.tsrx';
import Timeline from '../../components/Timeline.tsrx';
import { agentChat } from '../../lib/agent-chat.tsrx';
import { settingsPage } from '../../lib/settings-pages.ts';
import { isClosedFor, standsBeside } from '../../lib/details-card.ts';
import { diffPanel } from '../../lib/diff-panel.tsrx';
import { git } from '../../lib/git.tsrx';
import { preferences } from '../../lib/preferences.tsrx';
import { projectTitle } from '../../lib/t3-client.ts';
import { isChangesKey, terminalCommand } from '../../lib/terminal-keys.ts';
import { isInTerminal, readyTerminals } from '../../lib/terminal-session.ts';
import { terminals } from '../../lib/terminals.tsrx';

export default function Thread({ params, url }: PageProps<{ threadId: string }>) @{
	const chat = agentChat();
	const settings = computed(() => settingsPage(url.searchParams.get('settings')));
	const diff = diffPanel();
	const repo = git();
	const drawer = terminals();
	const prefs = preferences();
	const here = state({ isMac: false });
	const conversation = element<HTMLElement | undefined>();
	const project = computed(() => projectTitle(chat.projects, chat.threadProjectId));
	const isBeside = computed(() => !isClosedFor(repo.closedCards, params.threadId));

	<div data-connection={chat.connection} attach={() => {
		here.isMac = isMacPlatform(navigator.platform);
		chat.connectShell(url.origin);
		prefs.start();
		chat.openThread(params.threadId);
		const stops = [repo.watch(url.origin, params.threadId, diff.whitespace === 'hidden'), drawer.watch(url.origin, params.threadId)];
		return () => stops.forEach((stop) => stop());
	}} onIdle={() => {}}
		onDocumentKeyDown={(event) => {
			// Spelled out in the condition: only then is the browser's own bookmark or downloads key stopped before this handler has loaded.
			if ((event.key === 'd' || event.key === 'j') && ((here.isMac && event.metaKey) || (!here.isMac && event.ctrlKey)) && !event.shiftKey && !event.altKey) event.preventDefault();
			if (event.repeat || document.querySelector('[aria-modal="true"][ui-open]')) return;
			const command = terminalCommand(event, isInTerminal(document.activeElement));
			if (command !== null) drawer.run(command);
			else if (isChangesKey(event)) diff.toggle();
		}}
	>
		<Sidebar home={false} threadId={params.threadId} projectId={chat.threadProjectId} />
		<div class="flex md:pl-(--sidebar-width)">
		<main el={conversation} data-details={isBeside ? 'true' : 'false'} class="conversation relative flex h-svh min-w-0 flex-1 flex-col bg-phone-screen md:bg-background">
			<header data-chat-header class="sticky top-0 z-10 grid h-11 shrink-0 grid-cols-[88px_minmax(0,1fr)_88px] items-center bg-phone-header md:hidden">
				<a href="/" aria-label="Back" class="flex size-11 items-center justify-center text-phone-foreground">
					<svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
				</a>
				<div class="min-w-0 text-center">
					<h1 class="truncate text-[16px] leading-5 font-semibold text-phone-foreground">{chat.threadTitle}</h1>
					<p class="truncate text-[12px] leading-4 text-phone-muted">{project}</p>
				</div>
				<div class="flex">
				<button type="button" data-details-toggle aria-label="Toggle thread details panel" aria-controls="thread-details" onClick={() => repo.toggleCard(params.threadId, standsBeside(conversation), isBeside)} class="flex size-11 cursor-pointer items-center justify-center text-phone-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
					<svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M7 8h10M7 12h10M7 16h10" /></svg>
				</button>
				<button type="button" aria-label="Toggle terminal drawer" title="Terminal (⌘J)" aria-pressed={drawer.view.isOpen ? 'true' : 'false'} disabled={!drawer.view.mayUse} onPointerEnter={() => void readyTerminals()} onFocus={() => void readyTerminals()} onClick={() => drawer.run('toggle')} class="flex size-11 cursor-pointer items-center justify-center text-phone-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-64">
					<svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M3 15h18" /></svg>
				</button>
				</div>
			</header>
			<header data-chat-header class="sticky top-0 z-10 hidden h-(--workspace-topbar-height) shrink-0 items-center bg-background px-5 text-sm md:flex">
				<ol class="m-0 flex min-w-0 list-none items-center gap-3 p-0">
					<li class="flex shrink-0 items-center gap-1.5 font-medium text-muted-foreground">
						<ProjectBadge title={project} />
						{project}
					</li>
					<li aria-hidden="true" class="text-icon-muted">{project === '' ? '' : '/'}</li>
					<li aria-current="page" class="min-w-0 truncate font-medium text-foreground">{chat.threadTitle}</li>
				</ol>
				<button type="button" data-details-toggle aria-label="Toggle thread details panel" aria-controls="thread-details" onClick={() => repo.toggleCard(params.threadId, standsBeside(conversation), isBeside)} class="details-toggle ms-auto flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
					<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M7 8h10M7 12h10M7 16h10" /></svg>
				</button>
				<button type="button" aria-label="Toggle terminal drawer" title="Terminal (⌘J)" aria-pressed={drawer.view.isOpen ? 'true' : 'false'} disabled={!drawer.view.mayUse} onPointerEnter={() => void readyTerminals()} onFocus={() => void readyTerminals()} onClick={() => drawer.run('toggle')} class="ms-1 flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-64 aria-pressed:bg-accent aria-pressed:text-foreground">
					<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M3 15h18" /></svg>
				</button>
				<button type="button" aria-label="Toggle changes" aria-pressed={diff.panel === 'open' ? 'true' : 'false'} title="Changes (⌘D)" onClick={() => diff.toggle()} class="ms-1 flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-accent aria-pressed:text-foreground">
					<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM9 10h6M12 13V7M9 17h6" /></svg>
				</button>
			</header>
			<ThreadDetails threadId={params.threadId} isNew={false} />
			<div class="relative flex min-h-0 flex-1 flex-col">
			<Timeline />
			<ProblemBar />
			<div data-composer-lane class="conversation-lane pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-linear-to-b from-phone-screen/0 via-phone-screen/60 to-phone-screen/90 px-3 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+6px)] md:from-background/0 md:via-background/80 md:to-background md:px-12 md:pb-5">
				<div class="pointer-events-auto">
					<Composer projectParam="" inThread={true} />
				</div>
			</div>
			</div>
			@if (drawer.view.wasOpen) {
				<TerminalDrawer />
			}
		</main>
		@if (diff.panel === 'open') {
			<DiffPanel origin={url.origin} threadId={params.threadId} />
		}
		</div>
		<CloseTerminalDialog />
		<CommitDialog />
		<DefaultBranchDialog />
		<PublishDialog origin={url.origin} threadId={params.threadId} />
		<Messages />
		<SettingsWindow page={settings} path={url.pathname} />
	</div>
}
