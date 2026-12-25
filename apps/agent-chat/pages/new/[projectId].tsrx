import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import NewThread from '../../components/NewThread.tsrx';
import SettingsWindow from '../../components/SettingsWindow.tsrx';
import Sidebar from '../../components/Sidebar.tsrx';
import { agentChat } from '../../lib/agent-chat.tsrx';
import { settingsPage } from '../../lib/settings-pages.ts';

export default function NewThreadPage({ params, url }: PageProps<{ projectId: string }>) @{
	const chat = agentChat();
	const settings = computed(() => settingsPage(url.searchParams.get('settings')));

	<div data-connection={chat.connection} attach={() => chat.connectShell(url.origin)} onIdle={() => {}}>
		<Sidebar home={false} threadId="" projectId={params.projectId} />
		<NewThread projectParam={params.projectId} home={false} origin={url.origin} />
		<SettingsWindow page={settings} path={url.pathname} />
	</div>
}
