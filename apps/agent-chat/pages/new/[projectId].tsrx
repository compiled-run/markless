import { element, state } from '@markless/core';
import { navigate, type PageProps } from '@markless/router';
import { agentChat } from '../../lib/agent-chat.tsrx';
import { DEV_REPLAY_MODELS, routeParam, threadPath } from '../../lib/t3-client.ts';

export default function NewThread({ params }: PageProps<{ projectId: string }>) @{
	const chat = agentChat();
	const message = element<HTMLTextAreaElement>();
	const model = element<HTMLSelectElement>();
	let draft = state('');

	<main onIdle={() => chat.connectShell()}>
		<p><a href="/">All projects</a></p>
		<h1>New thread</h1>
		<form
			onSubmit={async (event) => {
				event.preventDefault();
				await chat.startThread(routeParam(params.projectId), model?.value ?? DEV_REPLAY_MODELS[0], draft);
				if (chat.send === 'sent') navigate(threadPath(chat.sentThreadId));
			}}
		>
			<label for={model}>Replay model</label>
			<select el={model} name="model">
				@for (const name of DEV_REPLAY_MODELS; key name) {
					<option value={name}>{name}</option>
				}
			</select>
			<label for={message}>Message</label>
			<textarea el={message} name="message" rows={4} value={draft} onInput={(event) => (draft = event.currentTarget.value)} />
			<button type="submit" disabled={chat.connection !== 'live' || chat.send === 'sending' || draft.trim() === ''}>Send</button>
		</form>
		<p data-send={chat.send}>Send: {chat.send}</p>
		@if (chat.sendError) {
			<p role="alert">{chat.sendError}</p>
		}
	</main>
}
