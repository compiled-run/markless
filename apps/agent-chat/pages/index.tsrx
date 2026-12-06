import NewThread from '../components/NewThread.tsrx';
import Sidebar from '../components/Sidebar.tsrx';
import { agentChat } from '../lib/agent-chat.tsrx';

export default function Home() @{
	const chat = agentChat();

	<div data-connection={chat.connection} onIdle={() => chat.connectShell()}>
		<Sidebar home={true} />
		<NewThread projectParam="" home={true} />
	</div>
}
