import { agentChat } from '../lib/agent-chat.tsrx';
import { newThreadPath, threadPath } from '../lib/t3-client.ts';

export default function Home() @{
	const chat = agentChat();

	<main onIdle={() => chat.connectShell()}>
		<h1>Projects and threads</h1>
		<p data-connection={chat.connection}>Connection: {chat.connection}</p>
		@if (chat.connectionError) {
			<p role="alert">{chat.connectionError}</p>
		}
		<h2>Projects</h2>
		<ul data-list="projects">
			@for (const project of chat.projects; key project.id) {
				<li data-project={project.id}>
					{project.title} <a href={newThreadPath(project.id)}>New thread</a>
				</li>
			}
		</ul>
		<h2>Threads</h2>
		<ul data-list="threads">
			@for (const thread of chat.threads; key thread.id) {
				<li data-thread={thread.id}>
					<a href={threadPath(thread.id)}>{thread.title}</a>
				</li>
			}
		</ul>
	</main>
}
