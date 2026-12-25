import { computed } from '@markless/core';
import { navigate } from '@markless/router';
import { accessOf } from '../lib/access-modes.ts';
import { agentChat } from '../lib/agent-chat.tsrx';
import { newThreadPath } from '../lib/t3-client.ts';
import AccessPicker from './AccessPicker.tsrx';
import Composer from './Composer.tsrx';
import ProjectBadge from './ProjectBadge.tsrx';
import ProjectMenu from './ProjectMenu.tsrx';

// T3's home: breadcrumb, "What should we build in <project>?" and the composer. Below 768px: the phone app's new chat screen.
export default function NewThread({ projectParam, home }: { readonly projectParam: string; readonly home: boolean }) @{
	const chat = agentChat();
	const project = computed(() => chat.projects.find((each) => each.id === projectParam) ?? chat.projects[0]);
	const title = computed(() => project?.title ?? '');
	const isScratch = computed(() => project?.isScratch ?? false);
	const others = computed(() => chat.projects.filter((each) => !each.isScratch));
	const access = computed(() => accessOf(chat.pickedAccess, `new:${projectParam}`, ''));

	<main
		class={home
			? 'hidden min-h-svh flex-col bg-background md:flex md:pl-(--sidebar-width)'
			: 'flex min-h-svh flex-col bg-phone-screen md:bg-background md:pl-(--sidebar-width)'}
	>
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
		</header>
		<div class="flex flex-1 flex-col justify-end px-3 pb-3 md:justify-center md:px-12 md:pb-24">
			@if (project) {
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
			<div class="mx-auto mt-1 hidden h-7 w-full max-w-(--chat-content-max-width) items-center justify-end px-1 md:flex [&_[aria-haspopup]]:text-xs [&_[aria-haspopup]]:font-normal">
				<AccessPicker mode={access} onPick={(mode) => chat.pickAccess(`new:${projectParam}`, mode)} />
			</div>
		</div>
	</main>
}
