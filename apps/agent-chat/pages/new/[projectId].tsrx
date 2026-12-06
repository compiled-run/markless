import type { PageProps } from '@markless/router';
import NewThread from '../../components/NewThread.tsrx';
import Sidebar from '../../components/Sidebar.tsrx';
import { agentChat } from '../../lib/agent-chat.tsrx';

export default function NewThreadPage({ params }: PageProps<{ projectId: string }>) @{
	const chat = agentChat();

	<div data-connection={chat.connection} onIdle={() => chat.connectShell()}>
		<Sidebar home={false} />
		<NewThread projectParam={params.projectId} home={false} />
	</div>
}
