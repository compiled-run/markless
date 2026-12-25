import { computed, element } from '@markless/core';
import { navigate } from '@markless/router';
import { modal } from '@markless/ui';
import { adding } from '../lib/adding.tsrx';
import { agentChat } from '../lib/agent-chat.tsrx';
import { escapeGoesTo, focusOnOpen } from '../lib/focus.ts';
import { newThreadPath } from '../lib/t3-client.ts';
import AddIcon from './AddIcon.tsrx';
import SetupIcon from './SetupIcon.tsrx';

const ROW_ID = 'add-row-';

/** The caret goes behind a text that was written for the reader, and the end of it into view. */
function showEnd(field: HTMLInputElement | undefined) {
	if (!field) return;
	field.setSelectionRange(field.value.length, field.value.length);
	field.scrollLeft = field.scrollWidth;
}

// T3's palette while it adds a project: a folder of the server's machine, a new one, or a clone. The message being written goes along.
export default function AddProject({ origin, projectId, draft }: { readonly origin: string; readonly projectId: string; readonly draft: string }) @{
	const chat = agentChat();
	const add = adding();
	const field = element<HTMLInputElement | undefined>();
	const isOpen = computed(() => add.isOpen);
	const view = computed(() => add.view);
	const at = computed(() => view.rows.findIndex((row) => row.key === view.at));
	const writings = computed(() => [view.written]);
	const enterKeys = computed(() => (view.submit?.needsModifier ? (navigator.platform.startsWith('Mac') ? '⌘ Enter' : 'Ctrl Enter') : 'Enter'));

	<modal.root
		open={isOpen}
		onChange={(open: boolean) => {
			if (!open) add.close();
		}}
	>
		<modal.backdrop class="dialog-backdrop palette-backdrop">
			<modal.content class="palette">
				<modal.title class="sr-only">Add project</modal.title>
				@if (isOpen) {
					<span
						hidden
						attach={() => {
							const page = location.pathname;
							focusOnOpen(field);
							const freeEscape = escapeGoesTo(() => add.back());
							const stop = add.watch(origin, projectId, (added) => {
								if (location.pathname !== page) return;
								chat.moveDraft(draft, added.projectId);
								navigate(newThreadPath(added.projectId));
							});
							return () => {
								freeEscape();
								stop();
							};
						}}
					></span>
				}
				<div class="palette-field">
					<button type="button" aria-label="Back" onClick={() => { add.back(); field?.focus({ preventScroll: true }); }} class="palette-back"><AddIcon icon="back" /></button>
					<input
						el={field}
						type="text"
						role="combobox"
						aria-expanded="true"
						aria-controls="add-rows"
						aria-activedescendant={at === -1 ? undefined : `${ROW_ID}${at}`}
						aria-label="Add project"
						autocomplete="off"
						autocapitalize="off"
						autocorrect="off"
						spellcheck={false}
						placeholder={view.placeholder}
						value={view.query}
						onInput={(event) => add.type(event.currentTarget.value)}
						onKeyDown={(event) => {
							if (event.isComposing || event.altKey) return;
							// Workaround: a key told apart by a helper would cancel every key, so the keys are named here.
							if (event.key === 'Enter' || event.key === 'ArrowDown' || event.key === 'ArrowUp' || (event.key === 'Tab' && !event.shiftKey && view.takesTab)) event.preventDefault();
							if (event.key === 'Backspace' && event.repeat) return;
							add.press(event.key, event.metaKey || event.ctrlKey);
							document.getElementById(`${ROW_ID}${at}`)?.scrollIntoView({ block: 'nearest' });
						}}
					/>
					@for (const writing of writings; key writing) {
						<span hidden attach={() => showEnd(field)}></span>
					}
					@if (view.submit) {
						<button
							type="button"
							disabled={!view.submit.isReady}
							aria-label={`${view.submit.label} (${enterKeys})`}
							onMouseDown={(event) => event.preventDefault()}
							onClick={() => add.submit()}
							class="palette-submit"
						>
							<span>{view.submit.label}</span>
							<kbd>{enterKeys}</kbd>
						</button>
					}
				</div>
				@if (view.summary) {
					<div class="palette-summary">
						@if (view.summary.heading !== '') {
							<p class="palette-heading">{view.summary.heading}</p>
						}
						<div class="palette-row">
							<AddIcon icon={view.summary.icon} />
							<span class="min-w-0 flex-1">
								<span class="block truncate">{view.summary.title}</span>
								<span class="block truncate text-xs text-muted-foreground">{view.summary.note}</span>
							</span>
						</div>
					</div>
				}
				@if (view.isReading) {
					<p role="status" class="px-4 py-3 text-sm text-muted-foreground">{view.note}</p>
				} @else if (view.note !== '') {
					<p role="status" class="px-4 py-10 text-center text-sm text-muted-foreground">{view.note}</p>
				}
				<div
					id="add-rows"
					role="listbox"
					aria-label="Add project"
					hidden={view.rows.length === 0 && view.heading === ''}
					onScroll={(event) => {
						const list = event.currentTarget;
						if (list.scrollTop + list.clientHeight > list.scrollHeight - 400) add.more();
					}}
					class="palette-rows"
				>
					@if (view.heading !== '') {
						<p role="presentation" class="palette-heading">{view.heading}</p>
					}
					@for (const row of view.rows; index place; key row.key) {
						<div
							id={`${ROW_ID}${place}`}
							role="option"
							aria-selected={row.key === view.at ? 'true' : 'false'}
							aria-disabled={row.missing === '' ? undefined : 'true'}
							aria-busy={row.key === view.pending ? 'true' : undefined}
							title={row.missing === '' ? undefined : row.missing}
							onPointerMove={() => { if (row.missing === '') add.point(row.key); }}
							onMouseDown={(event) => event.preventDefault()}
							onClick={() => add.pick(row.key)}
							class="palette-row"
						>
							<AddIcon icon={row.icon} />
							<span class={row.missing === '' ? 'flex min-w-0 flex-1 items-baseline gap-1.5' : 'min-w-0 flex-1'}>
								<span class="block truncate">{row.title}</span>
								<span class="palette-note">{row.note}</span>
							</span>
							@if (row.missing !== '') {
								<span class="palette-missing">Setup Required</span>
							}
							@if (row.key === view.pending) {
								<span class="palette-reading"><SetupIcon status="running" /></span>
							}
						</div>
					}
				</div>
				<div class="palette-keys">
					<span><kbd>↑</kbd><kbd>↓</kbd>Navigate</span>
					@if (view.enterDoes !== '') {
						<span><kbd>Enter</kbd>{view.enterDoes}</span>
					}
					@if (view.step !== 'sources') {
						<span><kbd>Backspace</kbd>Back</span>
					}
					<span><kbd>Esc</kbd>{view.step === 'sources' ? 'Close' : 'Back'}</span>
				</div>
			</modal.content>
		</modal.backdrop>
	</modal.root>
}
