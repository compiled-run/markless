import type { PageProps } from '@markless/router';
import NewThread from '../components/NewThread.tsrx';
import Sidebar from '../components/Sidebar.tsrx';
import { agentChat } from '../lib/agent-chat.tsrx';

export default function Home({ url }: PageProps) @{
	const chat = agentChat();

	<div data-connection={chat.connection} attach={() => {
		chat.openHome();
		chat.connectShell(url.origin);
	}} onIdle={() => {}}>
		<Sidebar home={true} threadId="" projectId="" />
		<NewThread projectParam="" home={true} origin={url.origin} />
	</div>
}
