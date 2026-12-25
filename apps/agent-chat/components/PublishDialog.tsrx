import { computed, element, state } from '@markless/core';
import { modal } from '@markless/ui';
import { focusOnOpen } from '../lib/focus.ts';
import { git } from '../lib/git.tsrx';
import { type HostChoice, type Published, publishHosts, publishRepository } from '../lib/publish.ts';
import { isRepositoryPath } from '../lib/publish-path.ts';

const BUTTON = 'h-8 cursor-pointer rounded-(--control-radius) border border-border bg-card px-2.5 text-sm font-medium text-foreground shadow-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-64';
const FIELD = 'h-9 w-full rounded-md border border-border bg-card px-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/25 placeholder:text-placeholder';
const STEPS = ['Provider', 'Repository', 'Summary'];

export default function PublishDialog({ origin, threadId }: { readonly origin: string; readonly threadId: string }) @{
	const repo = git();
	const isOpen = computed(() => repo.view.asking === 'publish');
	const publishing = element<HTMLOListElement | undefined>();
	let step = state<'provider' | 'repository' | 'summary'>('provider');
	let hosts = state<readonly HostChoice[]>([]);
	let looking = state<'looking' | 'found' | 'failed'>('looking');
	let picked = state('');
	let path = state('');
	let visibility = state<'private' | 'public'>('private');
	let remote = state('origin');
	let protocol = state<'ssh' | 'https'>('ssh');
	let sending = state<'idle' | 'sending'>('idle');
	let failure = state('');
	let published = state<Published | null>(null);
	const host = computed(() => hosts.find((each) => each.kind === picked && each.missing === '') ?? hosts.find((each) => each.missing === '') ?? null);
	const repository = computed(() => path || (host?.account ? `${host.account}/` : ''));

	<modal.root
		open={isOpen}
		onChange={(open: boolean) => {
			if (!open) repo.askNothing();
		}}
	>
		<modal.backdrop class="dialog-backdrop">
			<modal.content class="dialog dialog-wide">
				<modal.title class="dialog-title">Publish repository</modal.title>
				<modal.description class="mt-2 text-sm text-muted-foreground">Pick where to host it, then point us at a repo to push to.</modal.description>
				<modal.close aria-label="Close" class="dialog-close">
					<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
				</modal.close>
				@if (isOpen) {
					<span
						hidden
						attach={async () => {
							focusOnOpen(publishing);
							step = 'provider';
							looking = hosts.length > 0 ? 'found' : 'looking';
							path = '';
							failure = '';
							published = null;
							try {
								hosts = await publishHosts(origin, true);
								looking = 'found';
								hosts = await publishHosts(origin, false);
							} catch {
								looking = 'failed';
							}
						}}
					></span>
				}
				<div class="mt-4 space-y-4">
					<ol el={publishing} tabindex={-1} class="m-0 flex list-none gap-4 p-0 text-xs outline-none">
						@for (const name of STEPS; key name) {
							<li aria-current={name.toLowerCase() === step ? 'step' : undefined} class="font-medium text-muted-foreground aria-[current=step]:text-foreground">{name}</li>
						}
					</ol>
					@if (step === 'provider') {
						<fieldset class="m-0 border-0 p-0">
							<legend class="mb-2 text-xs font-medium">Provider</legend>
							@if (looking === 'looking') {
								<div role="status" aria-label="Looking for git hosts" class="flex py-3"><span class="git-spinner size-4"></span></div>
							} @else if (looking === 'failed') {
								<p role="alert" class="text-xs text-destructive">The server could not say which hosts it can reach.</p>
							}
							<div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
								@for (const each of hosts; key each.kind) {
									<label data-ready={each.missing === '' ? 'true' : 'false'} class="host-choice">
										<input type="radio" name="publish-host" value={each.kind} checked={host?.kind === each.kind} disabled={each.missing !== ''} onChange={() => { picked = each.kind; path = ''; }} />
										<span class="min-w-0 flex-1">
											<span class="block truncate text-sm font-medium">{each.label}</span>
											@if (each.missing) {
												<span class="block text-xs text-muted-foreground"><strong class="font-medium text-warning-foreground">Setup required.</strong> {each.missing}</span>
											}
										</span>
									</label>
								}
							</div>
						</fieldset>
					} @else if (step === 'repository') {
						<div class="space-y-4">
							<label class="block space-y-1.5">
								<span class="text-xs font-medium">{host?.host ? `Repository on ${host.host}` : 'Repository'}</span>
								<input type="text" value={repository} placeholder={host?.example ?? 'owner/name'} disabled={sending === 'sending'} onInput={(event) => { path = event.currentTarget.value; }} class={`${FIELD} font-mono`} />
							</label>
							<fieldset disabled={sending === 'sending'} class="m-0 border-0 p-0">
								<legend class="mb-2 text-xs font-medium">Visibility</legend>
								<div class="grid grid-cols-2 gap-2">
									<label class="host-choice" data-ready="true">
										<input type="radio" name="publish-visibility" checked={visibility === 'private'} onChange={() => { visibility = 'private'; }} />
										<span><span class="block text-sm font-medium">Private</span><span class="block text-xs text-muted-foreground">Only invited people</span></span>
									</label>
									<label class="host-choice" data-ready="true">
										<input type="radio" name="publish-visibility" checked={visibility === 'public'} onChange={() => { visibility = 'public'; }} />
										<span><span class="block text-sm font-medium">Public</span><span class="block text-xs text-muted-foreground">Anyone on the web</span></span>
									</label>
								</div>
							</fieldset>
							<details>
								<summary class="cursor-pointer text-xs font-medium text-muted-foreground">Advanced</summary>
								<div class="mt-3 grid gap-3 sm:grid-cols-2">
									<label class="space-y-1.5">
										<span class="block text-xs font-medium">Remote</span>
										<input type="text" value={remote} placeholder="origin" onInput={(event) => { remote = event.currentTarget.value; }} class={FIELD} />
									</label>
									<label class="space-y-1.5">
										<span class="block text-xs font-medium">Protocol</span>
										<select onChange={(event) => { protocol = event.currentTarget.value === 'https' ? 'https' : 'ssh'; }} class={FIELD}>
											<option value="ssh" selected={protocol === 'ssh'}>SSH</option>
											<option value="https" selected={protocol === 'https'}>HTTPS</option>
										</select>
									</label>
								</div>
							</details>
							@if (failure) {
								<p role="alert" class="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"><strong class="block font-medium">Publish failed</strong>{failure}</p>
							}
						</div>
					} @else {
						<div class="space-y-3 text-center">
							<h3 class="text-sm font-semibold">{published?.title ?? ''}</h3>
							<p class="text-xs text-muted-foreground">{published?.note ?? ''}</p>
							<a href={published?.url ?? ''} target="_blank" rel="noreferrer" class="font-mono text-xs text-primary">{published?.name ?? ''}</a>
						</div>
					}
					<div class="flex justify-end gap-2 pt-2">
						@if (step === 'summary') {
							<modal.close class="dialog-primary">Done</modal.close>
						} @else if (step === 'provider') {
							<>
								<modal.close class={BUTTON}>Cancel</modal.close>
								<button type="button" disabled={host === null} onClick={() => { step = 'repository'; }} class="dialog-primary">Next</button>
							</>
						} @else {
							<>
								<button type="button" disabled={sending === 'sending'} onClick={() => { step = 'provider'; }} class={BUTTON}>Back</button>
								<button
									type="button"
									disabled={sending === 'sending' || host === null || !isRepositoryPath(repository)}
									onClick={async () => {
										if (host === null) return;
										failure = '';
										sending = 'sending';
										const answer = await publishRepository(origin, threadId, { kind: host.kind, repository, visibility, remote, protocol });
										sending = 'idle';
										if (answer.published) {
											published = answer.published;
											step = 'summary';
										} else failure = answer.error;
									}}
									class="dialog-primary"
								>{sending === 'sending' ? 'Publishing...' : 'Publish'}</button>
							</>
						}
					</div>
				</div>
			</modal.content>
		</modal.backdrop>
	</modal.root>
}
