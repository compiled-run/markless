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
			send: 'idle' as SendPhase,
			sendError: '',
			sentThreadId: '',
		});

		return {
			...box,

			// Written with .then: Markless refuses an async shared method that writes on both sides of an await.
			pair(token: string) {
				box.pairing = 'pairing';
				box.pairingError = '';
				return exchangePairingToken(token).then((result) => {
					box.pairing = result.authenticated ? 'paired' : 'rejected';
					box.pairingError = result.error;
				});
			},

			connectShell() {
				if (box.connection !== 'idle') return;
				box.connection = 'connecting';
				watchShell((view) => {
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
				watchThread(threadId, (view) => {
					box.threadTitle = view.title;
					box.threadProjectId = view.projectId;
					box.timeline = view.timeline;
				});
			},

			toggleFold(runId: string) {
				toggleRun(runId);
			},

			sendFollowUp(threadId: string, text: string) {
				box.send = 'sending';
				box.sendError = '';
				return sendToThread(threadId, text).then((result) => {
					box.sendError = result.error;
					box.send = result.error === '' ? 'sent' : 'failed';
				});
			},

			startThread(projectId: string, model: string, text: string) {
				box.send = 'sending';
				box.sendError = '';
				return startDevReplayThread({ projectId, model, text }).then((result) => {
					box.sentThreadId = result.threadId;
					box.sendError = result.error;
					box.send = result.error === '' ? 'sent' : 'failed';
				});
			},
		};
	},
	{ scope: 'app' },
);
