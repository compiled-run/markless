// What the reader set in the settings window and no other store keeps. Kept in this browser; the server reads it too, so a page arrives right.
import { shared, storage } from '@markless/core';
import { askBeforeClosing } from './close-question.ts';
import { useTimeFormat } from './message-time.ts';
import { redrawThread } from './t3-client.ts';

export const preferences = shared(
	() => {
		let timeFormat = storage('settings-time', 'locale');
		let sendKey = storage('settings-send', 'enter');
		let terminalClose = storage('settings-terminal-close', 'ask');

		return {
			timeFormat,
			sendKey,
			terminalClose,

			setTimeFormat(next: string) {
				timeFormat = next;
				if (useTimeFormat(next)) redrawThread();
			},
			setSendKey(next: string) {
				sendKey = next;
			},
			setTerminalClose(next: 'ask' | 'close') {
				terminalClose = next;
				askBeforeClosing(next === 'ask');
			},

			/** Hands the parts of the app outside page state what was picked on an earlier visit. */
			start() {
				askBeforeClosing(terminalClose === 'ask');
				if (useTimeFormat(timeFormat)) redrawThread();
			},
		};
	},
	{ scope: 'app' },
);
