import { popover } from '@markless/ui';
import SetupCard from './SetupCard.tsrx';
import SetupIcon from './SetupIcon.tsrx';

// While the agent works already: what is left of making its worktree, behind a press.
export default function BackgroundSetup() @{
	<popover.root class="ms-auto shrink-0">
		<popover.trigger aria-label="Background setup is still running. Show setup progress." class="setup-chip">
			<SetupIcon status="running" />
			Background setup
		</popover.trigger>
		<popover.content aria-label="Worktree setup progress" class="setup-popover">
			<SetupCard />
		</popover.content>
	</popover.root>
}
