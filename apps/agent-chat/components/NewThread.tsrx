import { agentChat } from '../lib/agent-chat.tsrx';
import { projectTitle, routeParam } from '../lib/t3-client.ts';
import Composer from './Composer.tsrx';

// T3's home: breadcrumb, "What should we build in <project>?" and the composer. Below 768px: the phone app's new chat screen.
export default function NewThread({ projectParam, home }: { readonly projectParam: string; readonly home: boolean }) @{
	const chat = agentChat();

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
				<li class="font-medium text-muted-foreground">{projectTitle(chat.projects, routeParam(projectParam))}</li>
				<li aria-hidden="true" class="text-icon-muted">/</li>
				<li aria-current="page" class="font-medium text-foreground">New thread</li>
			</ol>
		</header>
		<div class="flex flex-1 flex-col justify-end px-3 pb-3 md:justify-center md:px-12 md:pb-24">
			<h1 class="mx-auto mb-6 hidden text-center text-[28px] tracking-tight text-foreground md:block">
				What should we build in <strong class="font-semibold">{projectTitle(chat.projects, routeParam(projectParam))}</strong>?
			</h1>
			<Composer projectParam={projectParam} inThread={false} />
		</div>
	</main>
}
