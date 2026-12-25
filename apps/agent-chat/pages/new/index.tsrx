import type { PageProps } from '@markless/router';
import NewThread from '../../components/NewThread.tsrx';
import Sidebar from '../../components/Sidebar.tsrx';
import { agentChat } from '../../lib/agent-chat.tsrx';

// Where "New thread" leads before the projects are known; the thread starts in the first one.
export default function NewThreadAnywhere({ url }: PageProps) @{
	const chat = agentChat();

	<div data-connection={chat.connection} attach={() => {
		chat.openHome();
		chat.connectShell(url.origin);
	}} onIdle={() => {}}>
		<Sidebar home={false} threadId="" projectId="" />
		<NewThread projectParam="" home={false} origin={url.origin} />
	</div>
}
