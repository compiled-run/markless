import { computed, element, state } from '@markless/core';
import { modal } from '@markless/ui';
import { focusOnOpen } from '../lib/focus.ts';
import { git } from '../lib/git.tsrx';

const BUTTON = 'h-8 cursor-pointer rounded-(--control-radius) border border-border bg-card px-2.5 text-sm font-medium text-foreground shadow-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-64 sm:h-7';

// T3's commit dialog: which files go in, and the message or none to have T3 write one.
export default function CommitDialog() @{
	const repo = git();
	const draft = computed(() => repo.view.commit);
	const isOpen = computed(() => repo.view.asking === 'commit');
	const commitMessage = element<HTMLTextAreaElement | undefined>();
	let choosing = state(false);
	let text = state('');

	<modal.root
		open={isOpen}
		onChange={(open: boolean) => {
			if (!open) repo.askNothing();
		}}
	>
		<modal.backdrop class="dialog-backdrop">
			<modal.content class="dialog dialog-wide">
				@if (isOpen) {
					<span hidden attach={() => { choosing = false; text = draft.message; focusOnOpen(commitMessage); }}></span>
				}
				<modal.title class="dialog-title">Commit changes</modal.title>
				<modal.description class="mt-2 text-sm text-muted-foreground">Review and confirm your commit. Leave the message blank to auto-generate one.</modal.description>
				<modal.close aria-label="Close" class="dialog-close">
					<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
				</modal.close>
				<div class="mt-4 space-y-3 rounded-xl bg-background p-3 text-sm ring-1 ring-black/5">
					<div class="grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1">
						<span class="text-muted-foreground">Folder</span>
						<span class="min-w-0 truncate font-medium">{repo.view.folder}</span>
						<span class="text-muted-foreground">Branch</span>
						<span class="flex min-w-0 items-center justify-between gap-2">
							<span class="min-w-0 font-medium [overflow-wrap:anywhere]">{draft.branch}</span>
							@if (draft.isDefaultBranch) {
								<span class="text-right text-warning">Default branch</span>
							}
						</span>
					</div>
					<div class="space-y-1">
						<div class="flex min-h-6 items-center justify-between">
							<div class="flex items-center gap-2">
								@if (choosing && draft.files.length > 0) {
									<input
										type="checkbox"
										aria-label="Include all files"
										checked={draft.included === draft.files.length}
										indeterminate={draft.included > 0 && draft.included < draft.files.length}
										onChange={() => repo.toggleAllFiles()}
										class="file-check"
									/>
								}
								<span class="text-muted-foreground">Files</span>
								@if (!choosing && draft.included < draft.files.length) {
									<span class="text-muted-foreground">({draft.included} of {draft.files.length})</span>
								}
							</div>
							@if (draft.files.length > 0) {
								<button type="button" onClick={() => { choosing = !choosing; }} class="h-6 cursor-pointer rounded-md px-2 text-xs font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">{choosing ? 'Done' : 'Edit'}</button>
							}
						</div>
						@if (draft.phase === 'loading') {
							<div role="status" aria-label="Reading the changed files" class="flex h-51 py-2"><span class="git-spinner size-4"></span></div>
						} @else if (draft.phase === 'failed') {
							<div role="alert" class="flex items-center justify-between gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive">
								<span>{draft.failure}</span>
								<button type="button" onClick={() => repo.readFilesAgain()} class={BUTTON}>Retry</button>
							</div>
						} @else if (draft.files.length === 0) {
							<p class="font-medium">none</p>
						} @else {
							<div>
								<ul aria-label="Changed files" class="m-0 h-44 list-none space-y-1 overflow-y-auto rounded-lg bg-card p-1 ring-1 ring-black/5">
									@for (const file of draft.files; key file.path) {
										<li>
											<label class="commit-file" data-choosing={choosing ? 'true' : 'false'} data-included={file.isIncluded ? 'true' : 'false'}>
												@if (choosing) {
													<input type="checkbox" aria-label={`Include ${file.path}`} checked={file.isIncluded} onChange={() => repo.toggleFile(file.path)} class="file-check" />
												}
												<span title={file.path} class="min-w-0 flex-1 truncate">{file.path}</span>
												@if (file.isIncluded) {
													<span class="shrink-0"><span class="text-emerald-500">+{file.additions}</span><span class="text-muted-foreground"> / </span><span class="text-red-500">-{file.deletions}</span></span>
												} @else {
													<span class="shrink-0 text-muted-foreground">Excluded</span>
												}
											</label>
										</li>
									}
								</ul>
								<div role="group" aria-label={`${draft.additions} additions, ${draft.deletions} deletions`} class="mt-2 flex justify-end font-mono">
									<span aria-hidden="true"><span class="text-emerald-500">+{draft.additions}</span><span class="text-muted-foreground">/</span><span class="text-red-500">-{draft.deletions}</span></span>
								</div>
							</div>
						}
					</div>
				</div>
				<div class="mt-3 space-y-1.5">
					<label for={commitMessage} class="text-sm font-medium">Commit message (optional)</label>
					<textarea
						el={commitMessage}
						dir="auto"
						rows={3}
						value={text}
						onInput={(event) => { text = event.currentTarget.value; }}
						placeholder="Leave empty to auto-generate"
						class="block h-17 w-full rounded-lg border border-border bg-card px-2 py-1 text-base outline-none focus:border-ring focus:ring-2 focus:ring-ring/25 placeholder:text-placeholder sm:text-sm"
					/>
				</div>
				<div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
					<modal.close class={BUTTON}>Cancel</modal.close>
					<button type="button" disabled={!repo.view.mayWrite || draft.included === 0} onClick={() => repo.commit(text, true)} class={BUTTON}>Commit on new branch</button>
					<button type="button" disabled={!repo.view.mayWrite || draft.included === 0} onClick={() => repo.commit(text, false)} class="dialog-primary">Commit</button>
				</div>
			</modal.content>
		</modal.backdrop>
	</modal.root>
}
