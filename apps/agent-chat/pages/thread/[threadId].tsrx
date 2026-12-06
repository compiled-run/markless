import type { PageProps } from '@markless/router';
import { agentChat } from '../../lib/agent-chat.tsrx';
import { routeParam } from '../../lib/t3-client.ts';

export default function Thread({ params }: PageProps<{ threadId: string }>) @{
	const chat = agentChat();

	<main onIdle={() => chat.openThread(routeParam(params.threadId))}>
		<style>
			pre {
				white-space: pre-wrap;
			}
		</style>
		<p><a href="/">All projects</a></p>
		<h1>{chat.threadTitle || 'Thread'}</h1>
		<ol>
			@for (const entry of chat.timeline; key entry.key) {
				<li data-kind={entry.kind} data-streaming={entry.streaming ? 'true' : 'false'}>
					@switch (entry.kind) {
						@case 'user': {
							<div>
								<p><strong>You:</strong></p>
								<pre data-role="user-text">{entry.text}</pre>
							</div>
						}
						@case 'assistant': {
							<div>
								<p><strong>Assistant{entry.streaming ? ' (writing)' : ''}:</strong></p>
								<pre data-role="assistant-text">{entry.text}</pre>
							</div>
						}
						@case 'command': {
							<div>
								<p><strong>Command:</strong> <code data-role="command-input">{entry.input}</code></p>
								<pre data-role="command-output">{entry.output}</pre>
								<p data-role="command-exit">Exit code: {entry.exitCode || 'not reported'}</p>
							</div>
						}
						@case 'file': {
							<p data-role="file-change">
								{entry.fileName}: {entry.additions || entry.deletions ? `+${entry.additions || 0} -${entry.deletions || 0}` : 'additions and deletions not reported'}
							</p>
						}
						@default: {
							<p data-role="other">{entry.text}</p>
						}
					}
				</li>
			}
		</ol>
	</main>
}
