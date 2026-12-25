import { menu } from '@markless/ui';
import { navigate } from '@markless/router';
import { agentChat } from '../lib/agent-chat.tsrx';
import { newThreadPath, type ProjectRow } from '../lib/t3-client.ts';
import ProjectBadge from './ProjectBadge.tsrx';

// The project a new thread starts in, as the word in T3's heading that opens the list of projects.
export default function ProjectMenu({ projectId, label, projects }: { readonly projectId: string; readonly label: string; readonly projects: readonly ProjectRow[] }) @{
	const chat = agentChat();

	<menu.root class="inline-block max-w-full min-w-0">
		<menu.trigger aria-label={`Project: ${label}`} class="project-menu-trigger">
			<span class="truncate">{label}</span>
		</menu.trigger>
		<menu.content aria-label="Projects" class="project-menu">
			@for (const project of projects; key project.id) {
				<menu.item
					value={project.id}
					onSelect={() => {
						chat.moveDraft(projectId, project.id);
						navigate(newThreadPath(project.id));
					}}
					class="project-menu-item"
				>
					<ProjectBadge title={project.title} />
					<span class="min-w-0 truncate">{project.title}</span>
				</menu.item>
			}
		</menu.content>
	</menu.root>
}
