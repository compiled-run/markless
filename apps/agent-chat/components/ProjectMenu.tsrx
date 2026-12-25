import { computed, element, state } from '@markless/core';
import { popover } from '@markless/ui';
import { navigate } from '@markless/router';
import { adding } from '../lib/adding.tsrx';
import { agentChat } from '../lib/agent-chat.tsrx';
import { newThreadPath, type ProjectRow } from '../lib/t3-client.ts';
import AddIcon from './AddIcon.tsrx';
import ProjectBadge from './ProjectBadge.tsrx';

// The project a new thread starts in, as the word in T3's heading that opens the list of projects.
export default function ProjectMenu({ projectId, label, projects }: { readonly projectId: string; readonly label: string; readonly projects: readonly ProjectRow[] }) @{
	const chat = agentChat();
	const add = adding();
	const projectSearch = element<HTMLInputElement | undefined>();
	let showing = state(false);
	let typed = state('');
	let at = state(0);
	const shown = computed(() => {
		const query = typed.trim().toLowerCase();
		return query === '' ? projects : projects.filter((project) => project.title.toLowerCase().includes(query));
	});

	// "Add project" is the last row until something is typed.
	const last = computed(() => (typed.trim() === '' ? shown.length : shown.length - 1));

	function openAdd() {
		showing = false;
		add.open();
	}

	function pick(project: ProjectRow | undefined) {
		if (!project) return;
		showing = false;
		chat.moveDraft(projectId, project.id);
		navigate(newThreadPath(project.id));
	}

	<popover.root
		open={showing}
		onChange={(next: boolean) => {
			showing = next;
			if (!next) return;
			typed = '';
			at = 0;
			projectSearch?.focus({ preventScroll: true });
		}}
		class="inline-block max-w-full min-w-0"
	>
		<popover.trigger aria-label={`Project: ${label}`} class="project-menu-trigger">
			<span class="truncate">{label}</span>
		</popover.trigger>
		<popover.content aria-label="Projects" class="project-menu">
			<label class="project-search">
				<svg class="size-4 shrink-0 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 21-4.34-4.34M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0" /></svg>
				<input
					el={projectSearch}
					type="search"
					role="combobox"
					aria-expanded="true"
					aria-controls="project-rows"
					aria-activedescendant={at <= last ? `project-row-${at}` : undefined}
					aria-label="Search projects"
					placeholder="Search projects..."
					value={typed}
					onInput={(event) => {
						typed = event.currentTarget.value;
						at = 0;
					}}
					onKeyDown={(event) => {
						if (event.isComposing || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter')) return;
						event.preventDefault();
						if (event.key === 'Enter') {
							if (at === shown.length && at === last) openAdd();
							else pick(shown.at(at));
							return;
						}
						at = Math.min(last, Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)));
						document.getElementById(`project-row-${at}`)?.scrollIntoView({ block: 'nearest' });
					}}
					class="min-w-0 flex-1 bg-transparent text-sm font-normal outline-none placeholder:text-placeholder"
				/>
			</label>
			<div id="project-rows" role="listbox" aria-label="Projects" class="project-rows">
				@for (const project of shown; index place; key project.id) {
					<div
						id={`project-row-${place}`}
						role="option"
						aria-selected={place === at ? 'true' : 'false'}
						onPointerEnter={() => { at = place; }}
						onClick={() => pick(project)}
						class="project-menu-item"
					>
						<ProjectBadge title={project.title} />
						<span class="min-w-0 truncate">{project.title}</span>
					</div>
				}
				@if (last === shown.length) {
					<div
						id={`project-row-${shown.length}`}
						role="option"
						aria-selected={at === shown.length ? 'true' : 'false'}
						onPointerEnter={() => { at = shown.length; }}
						onClick={() => openAdd()}
						class="project-menu-item"
					>
						<AddIcon icon="folder-plus" />
						<span class="min-w-0 truncate">Add project</span>
					</div>
				}
			</div>
			@if (last === -1) {
				<p role="status" class="px-3 py-2 text-xs text-muted-foreground">No matching projects.</p>
			}
		</popover.content>
	</popover.root>
}
