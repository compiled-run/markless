import type { PageProps } from '@markless/router';
import NewThread from '../../components/NewThread.tsrx';
import Sidebar from '../../components/Sidebar.tsrx';
import { agentChat } from '../../lib/agent-chat.tsrx';

export default function NewThreadPage({ params, url }: PageProps<{ projectId: string }>) @{
	const chat = agentChat();

	<div data-connection={chat.connection} attach={() => chat.connectShell(url.origin)} onIdle={() => {}}>
		<Sidebar home={false} threadId="" projectId={params.projectId} />
		<NewThread projectParam={params.projectId} home={false} origin={url.origin} />
	</div>
}
