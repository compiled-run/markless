import { computed, element } from '@markless/core';
import { navigate } from '@markless/router';
import { accessOf } from '../lib/access-modes.ts';
import { adding } from '../lib/adding.tsrx';
import { agentChat } from '../lib/agent-chat.tsrx';
import { newThreadPath } from '../lib/t3-client.ts';
import { isClosedFor, standsBeside } from '../lib/details-card.ts';
import { cloning } from '../lib/cloning.tsrx';
import { git } from '../lib/git.tsrx';
import { kept } from '../lib/kept.ts';
import { makesWorktree, NOT_PICKED } from '../lib/new-place.ts';
import AccessPicker from './AccessPicker.tsrx';
import AddProject from './AddProject.tsrx';
import ApproveCommandsDialog from './ApproveCommandsDialog.tsrx';
import BranchPicker from './BranchPicker.tsrx';
import CloneBanner from './CloneBanner.tsrx';
import Composer from './Composer.tsrx';
import JustSent from './JustSent.tsrx';
import Messages from './Messages.tsrx';
import ProblemBar from './ProblemBar.tsrx';
import ProjectBadge from './ProjectBadge.tsrx';
import ProjectMenu from './ProjectMenu.tsrx';
import ThreadDetails from './ThreadDetails.tsrx';
import WorkspacePicker from './WorkspacePicker.tsrx';

const CARD = 'new';

// T3's home: breadcrumb, "What should we build in <project>?" and the composer. Below 768px: the phone app's new chat screen.
export default function NewThread({ projectParam, home, origin }: { readonly projectParam: string; readonly home: boolean; readonly origin: string }) @{
	const chat = agentChat();
	const repo = git();
	const add = adding();
	const clone = cloning();
	const page = element<HTMLElement | undefined>();
	const project = computed(() => chat.projects.find((each) => each.id === (projectParam || chat.homeProject)) ?? chat.projects[0]);
	// The folder is followed anew for each project.
	const followed = computed(() => (project ? [project.id] : []));
	const start = computed(() => repo.view.start);
	const isBeside = computed(() => !isClosedFor(repo.closedCards, CARD));
	const title = computed(() => project?.title ?? '');
	const isScratch = computed(() => project?.isScratch ?? false);
	const others = computed(() => chat.projects.filter((each) => !each.isScratch));
	const leaving = computed(() => chat.leaving !== null);
	const access = computed(() => accessOf(chat.pickedAccess, `new:${projectParam}`, ''));

	<div class={home ? 'hidden bg-background md:block md:pl-(--sidebar-width)' : 'bg-phone-screen md:bg-background md:pl-(--sidebar-width)'}>
	<main el={page} data-details={isBeside ? 'true' : 'false'} class="conversation relative flex min-h-svh flex-col">
		@for (const id of followed; key id) {
			<span
				hidden
				attach={() => {
					const leaveFolder = repo.watchNew(origin, id, kept(chat.pickedPlaces, id, NOT_PICKED), (place) => chat.pickPlace(id, place));
					const leaveClone = clone.watch(origin, id);
					return () => {
						leaveFolder();
						leaveClone();
					};
				}}
			></span>
		}
		<header class="sticky top-0 z-10 grid h-11 shrink-0 grid-cols-[44px_minmax(0,1fr)_44px] items-center bg-phone-header md:hidden">
			<a href="/" aria-label="Back" class="flex size-11 items-center justify-center text-phone-foreground">
				<svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
			</a>
			<p class="truncate text-center text-[16px] font-semibold text-phone-foreground">New thread</p>
		</header>
		<header class="hidden h-(--workspace-topbar-height) shrink-0 items-center px-5 text-sm md:flex">
			<ol class="m-0 flex min-w-0 list-none items-center gap-3 p-0">
				<li class="flex items-center gap-1.5 font-medium text-muted-foreground">
					<ProjectBadge title={title} />
					{title}
				</li>
				<li aria-hidden="true" class="text-icon-muted">{title === '' ? '' : '/'}</li>
				<li aria-current="page" class="font-medium text-foreground">New thread</li>
			</ol>
			<button type="button" data-details-toggle aria-label="Toggle thread details panel" aria-controls="thread-details" onClick={() => repo.toggleCard(CARD, standsBeside(page), isBeside)} class="details-toggle ms-auto flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
				<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M7 8h10M7 12h10M7 16h10" /></svg>
			</button>
		</header>
		<ThreadDetails threadId={CARD} isNew={true} />
		<div class="relative"><ProblemBar /></div>
		<div class="new-thread-lane flex flex-1 flex-col justify-end px-3 pb-3 md:justify-center md:px-12 md:pb-24">
			@if (leaving) {
				<div class="leaving conversation-column mx-auto w-full max-w-(--chat-content-max-width) flex-1"><JustSent /></div>
			}
			@if (!project && chat.connection === 'live') {
				<div class="mb-4 flex flex-col items-center">
					<h1 class="text-center text-2xl font-normal tracking-tight text-foreground md:text-3xl"><button type="button" onClick={() => add.open()} class="project-menu-trigger">Add a project</button> to start</h1>
				</div>
			}
			@if (project && !leaving) {
				<div class="mb-4 flex flex-col items-center">
					<h1 class="flex max-w-full flex-wrap items-baseline justify-center gap-x-2 text-center text-2xl font-normal tracking-tight text-foreground md:text-3xl">
						{isScratch ? 'What should we work on?' : 'What should we build in'}
						@if (!isScratch) {
							<span class="inline-flex max-w-full min-w-0 items-baseline"><ProjectMenu projectId={projectParam} label={title} projects={others} />?</span>
						}
					</h1>
					@if (isScratch) {
						<p class="mt-2 flex h-6 items-center text-sm"><ProjectMenu projectId={projectParam} label="No project" projects={others} /></p>
					} @else if (chat.offersScratch) {
						<p class="mt-2 flex h-6 items-center text-sm">
							<button
								type="button"
								class="no-project"
								onClick={async () => {
									const from = projectParam;
									const opened = await chat.startWithoutProject();
									if (opened === '') return;
									chat.moveDraft(from, opened);
									navigate(newThreadPath(opened));
								}}
							>or start without a project</button>
						</p>
					}
				</div>
			}
			<Composer projectParam={projectParam} inThread={false} />
			<div class="composer-strip mx-auto flex w-full max-w-(--chat-content-max-width)">
				<WorkspacePicker start={start} look="strip" onPick={(kind) => repo.pickWorkspace(kind)} />
				<span class="flex-1"></span>
				@if (repo.view.phase === 'repository' && start.isKnown) {
					<BranchPicker
						look="strip"
						branch={start.branchLabel}
						fromRemote={makesWorktree(start.place) ? start.place.fromRemote : null}
						onRemote={(isRemote) => repo.startFromRemote(isRemote)}
						rows={repo.view.branches}
						note={repo.view.branchesNote}
						isBusy={repo.view.isSwitching}
						onOpen={() => repo.openBranches()}
						onSearch={(typed) => repo.searchBranches(typed)}
						onMore={() => repo.moreBranches()}
						onPick={(name) => repo.pickBranch(name)}
					/>
				}
				<AccessPicker mode={access} onPick={(mode) => chat.pickAccess(`new:${projectParam}`, mode)} />
			</div>
			<CloneBanner />
		</div>
	</main>
	<AddProject origin={origin} projectId={projectParam || chat.homeProject} draft={projectParam} />
	<ApproveCommandsDialog />
	<Messages />
	</div>
}
