// Bridges T3 Code's client-runtime (lib/t3-client.ts) into Markless shared state.
import { shared, state } from '@markless/core';
import {
	exchangePairingToken,
	type ProjectRow,
	sendToThread,
	startDevReplayThread,
	toggleRun,
	type ThreadRow,
	type TimelineEntry,
	watchShell,
	watchThread,
} from './t3-client.ts';

export type PairingPhase = 'unpaired' | 'pairing' | 'paired' | 'rejected';
export type ConnectionPhase = 'idle' | 'connecting' | 'live' | 'failed';
export type SendPhase = 'idle' | 'sending' | 'sent' | 'failed';
// T3's timeline follow: the timeline keeps its end in view while following; the reader scrolling away releases it.
export type TimelineFollow = 'following' | 'released';

export const agentChat = shared(
	() => {
		const box = state({
			pairing: 'unpaired' as PairingPhase,
			pairingError: '',
			connection: 'idle' as ConnectionPhase,
			connectionError: '',
			projects: [] as ProjectRow[],
			threads: [] as ThreadRow[],
			threadId: '',
			threadTitle: '',
			threadProjectId: '',
			timeline: [] as TimelineEntry[],
			follow: 'following' as TimelineFollow,
			send: 'idle' as SendPhase,
			sendError: '',
			sentThreadId: '',
			// The T3 server's origin the shell connected to; later calls reach the same server.
			server: '',
		});

		return {
			...box,

			async pair(origin: string, token: string) {
				box.pairing = 'pairing';
				box.pairingError = '';
				const result = await exchangePairingToken(origin, token);
				box.pairing = result.authenticated ? 'paired' : 'rejected';
				box.pairingError = result.error;
			},

			connectShell(origin: string) {
				if (box.connection !== 'idle') return;
				box.server = origin;
				box.connection = 'connecting';
				watchShell(origin, (view) => {
					box.connection = view.status;
					box.connectionError = view.error;
					box.projects = view.projects;
					box.threads = view.threads;
				});
			},

			openThread(threadId: string) {
				if (box.threadId === threadId) return;
				box.threadId = threadId;
				box.timeline = [];
				box.follow = 'following';
				watchThread(box.server, threadId, (view) => {
					box.threadTitle = view.title;
					box.threadProjectId = view.projectId;
					box.timeline = view.timeline;
				});
			},

			readerScrolled(atEnd: boolean) {
				box.follow = atEnd ? 'following' : 'released';
			},

			toggleFold(runId: string) {
				toggleRun(runId);
			},

			async sendFollowUp(threadId: string, text: string) {
				// As T3 does: your own message is followed, wherever you had scrolled.
				box.follow = 'following';
				box.send = 'sending';
				box.sendError = '';
				const result = await sendToThread(box.server, threadId, text);
				box.sendError = result.error;
				box.send = result.error === '' ? 'sent' : 'failed';
			},

			async startThread(projectId: string, model: string, text: string) {
				box.send = 'sending';
				box.sendError = '';
				const result = await startDevReplayThread({ origin: box.server, projectId, model, text });
				box.sentThreadId = result.threadId;
				box.sendError = result.error;
				box.send = result.error === '' ? 'sent' : 'failed';
			},
		};
	},
	{ scope: 'app' },
);
