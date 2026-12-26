// One chat page on a browser, an iPhone and an Android phone: a tap on any of them is made on all three, as the phone tests do, and each phone is checked against the web.
import { computed, state } from '@markless/core';
import { ADDRESS, CHANNELS, GUILD, NAMES, PEOPLE, TARGETS, latest, nextReply, said, titleOf } from './chat.ts';
import type { Sent } from './chat.ts';

const INK = '/examples/ink/native-targets-same-';

export default function SameChat() @{
	let channel = state('');
	let sent = state<readonly Sent[]>([]);
	let opened = state<readonly string[]>([]);
	let by = state('');
	let touched = state('');
	let beat = state(0);
	const shown = computed(() => latest(channel, sent));
	const title = computed(() => titleOf(channel));
	const reply = computed(() => nextReply(channel, sent));
	const phase = computed(() => (beat === 0 ? 'rest' : beat % 2 === 0 ? 'even' : 'odd'));

	function tap(who: string, what: string) {
		by = who;
		touched = what;
		beat += 1;
	}

	function open(who: string, id: string) {
		tap(who, 'row-' + id);
		channel = id;
		if (!opened.includes(id)) opened = [...opened, id];
	}

	function leave(who: string) {
		if (!channel) return;
		tap(who, 'back');
		channel = '';
	}

	function post(who: string) {
		const text = reply;
		if (!text) return;
		tap(who, 'send');
		sent = [...sent, { id: 'you-' + sent.length, from: 'you', text, channel }];
	}

	<figure class="same-chat" data-beat={phase} data-page={channel ? 'chat' : 'list'}>
		<div class="devices">
			@for (const target of TARGETS; key target) {
				<div class="device" data-target={target} data-by={by === target ? 'yes' : 'no'}>
					<div class="screen">
						<div class="bars" />
						<section class="list" inert={channel !== ''}>
							<img class="keep" src={INK + 'keep.svg'} alt="" />
							<p class="guild">{GUILD}</p>
							<p class="kind">Text channels</p>
							<ul class="channels">
								@for (const each of CHANNELS; key each.id) {
									<li>
										<button class="row" onClick={() => open(target, each.id)}>
											<span class="hash">#</span>
											<span class="channel">{each.id}</span>
											<b class="unread" data-on={each.unread > 0 && !opened.includes(each.id) ? 'yes' : 'no'}>
												{each.unread}
											</b>
											<img class="finger" src={INK + 'finger.svg'} alt="" data-on={touched === 'row-' + each.id ? 'yes' : 'no'} />
										</button>
									</li>
								}
							</ul>
							<p class="event">
								<b>Raid night</b>
								<span>Tonight at nine, by the keep gate</span>
							</p>
							<p class="kind">Online</p>
							<p class="online">
								<img class="face" src={INK + 'juno.light.svg'} alt="Juno" style={'--tint: ' + PEOPLE.juno.tint} />
								<img class="face" src={INK + 'rafa.light.svg'} alt="Rafa" style={'--tint: ' + PEOPLE.rafa.tint} />
								<img class="face" src={INK + 'mei.light.svg'} alt="Mei" style={'--tint: ' + PEOPLE.mei.tint} />
								<img class="face" src={INK + 'tobi.light.svg'} alt="Tobi" style={'--tint: ' + PEOPLE.tobi.tint} />
							</p>
						</section>
						<section class="chat" inert={channel === ''}>
							<div class="log">
								<div class="intro">
									<p class="big-hash">#</p>
									<p class="welcome">{'Welcome to #' + channel}</p>
									<p class="start">The start of the channel.</p>
								</div>
								<ol class="messages">
									@for (const message of shown; key message.id) {
										<li class="message" data-photo={message.photo ? 'yes' : 'no'}>
											<img
												class="face"
												src={INK + message.from + '.light.svg'}
												alt=""
												style={'--tint: ' + PEOPLE[message.from].tint}
											/>
											<p class="who">{PEOPLE[message.from].name}</p>
											<img class="photo" src={INK + 'cat.light.svg'} alt="A cat in a box too small for him" />
											<p class="text">{message.text}</p>
										</li>
									}
								</ol>
							</div>
							<button
								class="composer"
								disabled={reply === ''}
								onClick={() => post(target)}
							>
								<span class="draft">{reply || 'Message #' + channel}</span>
								<span class="send">
									<img src={INK + 'send.svg'} alt="" />
									<img class="finger" src={INK + 'finger.svg'} alt="" data-on={touched === 'send' ? 'yes' : 'no'} />
								</span>
							</button>
						</section>
					</div>
					<img class="frame" src={INK + (target === 'web' ? 'browser' : target === 'ios' ? 'iphone' : 'android') + '.svg'} alt="" />
					<div class="chrome">
						@if (target === 'web') {
							<>
								<p class="tab">{title}</p>
								<p class="address">{ADDRESS + (channel ? '/' + channel : '')}</p>
							</>
						} @else {
							<>
								<p class="clock">9:41</p>
								<p class="title">{title}</p>
							</>
						}
						<button class="back" aria-label={'Back on ' + NAMES[target]} disabled={channel === ''} onClick={() => leave(target)}>
							<img src={INK + 'back-' + target + '.svg'} alt="" />
							<img class="finger" src={INK + 'finger.svg'} alt="" data-on={touched === 'back' ? 'yes' : 'no'} />
						</button>
					</div>
					<p class="name">
						<span>{NAMES[target]}</span>
						@if (target !== 'web') {
							<>
								<img class="tick" src={INK + 'tick.svg'} alt="" />
								<span class="same">same as web</span>
							</>
						}
					</p>
				</div>
			}
		</div>
		<p class="sr" aria-live="polite">{beat === 0 ? '' : said(channel, sent.length)}</p>
		<style>
			.same-chat {
				margin: var(--space-m) 0;
				font-family: inherit;
				container-type: inline-size;
			}

			.same-chat .devices {
				display: grid;
				grid-template-columns: repeat(3, 1fr);
				gap: 3%;
			}

			.same-chat .device {
				position: relative;
				container-type: inline-size;
				--u: calc(100cqi / 352);
				aspect-ratio: 352 / 760;
				--sheet: color-mix(in oklch, var(--paper) 45%, white);
				--bar: color-mix(in oklch, var(--ink) 7%, var(--sheet));
				--line: color-mix(in oklch, var(--ink) 18%, transparent);

				html.dark & {
					--sheet: var(--figure-sheet);
					--bar: var(--raised);
				}
			}

			.same-chat .frame {
				position: absolute;
				inset: 0 0 auto;
				width: 100%;
				aspect-ratio: 352 / 724;
				pointer-events: none;
				user-select: none;
			}

			.same-chat .screen {
				position: absolute;
				left: calc(22 * var(--u));
				top: calc(22 * var(--u));
				width: calc(300 * var(--u));
				height: calc(666 * var(--u));
				overflow: hidden;
				border-radius: calc(40 * var(--u));
				background: var(--sheet);
				color: var(--ink);
				font-size: calc(17 * var(--u));
				line-height: 1.25;
				--top: calc(98 * var(--u));
			}

			.same-chat [data-target='web'] .screen {
				border-radius: calc(4 * var(--u));
				height: calc(628 * var(--u));
				--top: calc(66 * var(--u));
			}

			.same-chat [data-target='android'] .bars {
				height: calc(96 * var(--u));
				background: var(--bar);
			}

			.same-chat .list,
			.same-chat .chat {
				position: absolute;
				inset: var(--top) 0 calc(18 * var(--u));
				display: flex;
				flex-direction: column;
				transition: opacity 120ms ease;
			}

			.same-chat [data-by='no'] :is(.list, .chat) {
				transition: opacity 140ms ease 300ms;
			}

			.same-chat [data-target='web'] .list,
			.same-chat [data-target='web'] .chat {
				bottom: calc(10 * var(--u));
			}

			.same-chat[data-page='chat'] .list,
			.same-chat[data-page='list'] .chat {
				opacity: 0;
			}

			.same-chat p,
			.same-chat ul,
			.same-chat ol {
				margin: 0;
				padding: 0;
				list-style: none;
			}

			.same-chat .keep {
				width: 100%;
				aspect-ratio: 300 / 120;
				border-bottom: 1.5px solid var(--line);
			}

			.same-chat .guild {
				padding: calc(8 * var(--u)) calc(16 * var(--u)) 0;
				font-size: calc(24 * var(--u));
				font-weight: 800;
			}

			.same-chat .kind {
				padding: calc(14 * var(--u)) calc(16 * var(--u)) calc(4 * var(--u));
				font-size: calc(13 * var(--u));
				font-weight: 700;
				letter-spacing: 0.06em;
				text-transform: uppercase;
				opacity: 0.65;
			}

			.same-chat button {
				position: relative;
				font: inherit;
				color: inherit;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
				user-select: none;
			}

			.same-chat .row {
				display: flex;
				gap: calc(8 * var(--u));
				align-items: center;
				width: calc(100% - 16 * var(--u));
				margin: 0 calc(8 * var(--u)) calc(4 * var(--u));
				padding: calc(12 * var(--u)) calc(10 * var(--u));
				border: 2px solid var(--ink);
				border-radius: calc(10 * var(--u));
				background: none;
				text-align: left;
				font-size: calc(19 * var(--u));
				font-weight: 600;
			}

			.same-chat .row:active {
				translate: 0 1px;
			}

			.same-chat .hash {
				font-size: calc(22 * var(--u));
				opacity: 0.55;
			}

			.same-chat .channel {
				flex: 1;
			}

			.same-chat .unread {
				min-width: calc(26 * var(--u));
				padding: 0 calc(6 * var(--u));
				border: 1.5px solid var(--ink);
				border-radius: 1em;
				background: var(--pink);
				color: var(--on-accent);
				font-size: calc(15 * var(--u));
				text-align: center;
			}

			.same-chat .unread[data-on='no'] {
				visibility: hidden;
			}

			.same-chat .event {
				display: grid;
				margin: calc(10 * var(--u)) calc(8 * var(--u)) 0;
				padding: calc(10 * var(--u)) calc(12 * var(--u));
				border: 2px solid var(--ink);
				border-radius: calc(10 * var(--u));
				background: color-mix(in oklch, var(--yellow) 55%, var(--cream));
				color: var(--on-accent);
				font-size: calc(15 * var(--u));
			}

			.same-chat .event b {
				font-size: calc(18 * var(--u));
			}

			.same-chat .online {
				display: flex;
				gap: calc(8 * var(--u));
				padding: 0 calc(16 * var(--u));
			}

			.same-chat .face {
				flex: none;
				width: calc(44 * var(--u));
				height: calc(44 * var(--u));
				border: 1.5px solid var(--ink);
				border-radius: 50%;
				background: var(--tint);
			}

			.same-chat .log {
				flex: 1;
				display: flex;
				flex-direction: column;
				justify-content: flex-end;
				gap: calc(14 * var(--u));
				min-height: 0;
				padding: calc(10 * var(--u)) calc(12 * var(--u));
				overflow: hidden;
				mask-image: linear-gradient(transparent, black calc(36 * var(--u)));
			}

			.same-chat .intro {
				flex: none;
				padding-bottom: calc(12 * var(--u));
				border-bottom: 1.5px solid var(--line);
			}

			.same-chat .big-hash {
				display: grid;
				place-items: center;
				width: calc(64 * var(--u));
				height: calc(64 * var(--u));
				margin-bottom: calc(8 * var(--u));
				border: 2px solid var(--ink);
				border-radius: 50%;
				background: color-mix(in oklch, var(--purple) 60%, var(--cream));
				color: var(--on-accent);
				font-size: calc(38 * var(--u));
				font-weight: 800;
			}

			.same-chat .welcome {
				font-size: calc(21 * var(--u));
				font-weight: 800;
			}

			.same-chat .start {
				font-size: calc(15 * var(--u));
				opacity: 0.7;
			}

			.same-chat .messages {
				flex: none;
				display: flex;
				flex-direction: column;
				gap: calc(12 * var(--u));
			}

			.same-chat .message {
				display: grid;
				grid-template-columns: auto 1fr;
				column-gap: calc(10 * var(--u));
				align-items: start;
			}

			.same-chat .message .face {
				grid-row: span 3;
			}

			.same-chat .who {
				font-size: calc(15 * var(--u));
				font-weight: 800;
			}

			.same-chat .photo {
				display: none;
				width: calc(170 * var(--u));
				margin: calc(4 * var(--u)) 0;
			}

			.same-chat .message[data-photo='yes'] .photo {
				display: block;
			}

			.same-chat .text {
				overflow-wrap: anywhere;
			}

			.same-chat .composer {
				display: flex;
				gap: calc(8 * var(--u));
				align-items: center;
				margin: 0 calc(10 * var(--u)) calc(8 * var(--u));
				padding: 0;
				border: 0;
				background: none;
				text-align: left;
			}

			.same-chat .draft {
				flex: 1;
				min-width: 0;
				padding: calc(9 * var(--u)) calc(12 * var(--u));
				border: 2px solid var(--ink);
				border-radius: calc(22 * var(--u));
				font-size: max(calc(16 * var(--u)), 11px);
				white-space: nowrap;
				overflow: hidden;
				text-overflow: ellipsis;
			}

			.same-chat .composer:disabled {
				cursor: default;
			}

			.same-chat .composer:disabled .draft {
				opacity: 0.5;
			}

			.same-chat .send {
				position: relative;
				display: block;
				flex: none;
				width: calc(46 * var(--u));
				height: calc(46 * var(--u));
				padding: 0;
				border: 2px solid var(--ink);
				border-radius: 50%;
				background: var(--pink);
			}

			.same-chat .send > img:first-child {
				width: 100%;
			}

			.same-chat .composer:disabled .send {
				opacity: 0.4;
			}

			.same-chat .chrome {
				position: absolute;
				inset: 0 0 auto;
				aspect-ratio: 352 / 724;
				pointer-events: none;
				font-size: calc(16 * var(--u));
				line-height: 1.2;
				color: var(--ink);
			}

			.same-chat .chrome > * {
				margin: 0;
				position: absolute;
				white-space: nowrap;
				overflow: hidden;
				text-overflow: ellipsis;
			}

			.same-chat .clock {
				top: calc(34 * var(--u));
				left: calc(52 * var(--u));
				font-weight: 800;
				font-size: calc(17 * var(--u));
			}

			.same-chat [data-target='android'] .clock {
				left: calc(40 * var(--u));
				top: calc(36 * var(--u));
				font-weight: 600;
				font-size: calc(15 * var(--u));
			}

			.same-chat .title {
				top: calc(80 * var(--u));
				left: calc(80 * var(--u));
				right: calc(80 * var(--u));
				text-align: center;
				font-weight: 800;
				font-size: calc(19 * var(--u));
			}

			.same-chat [data-target='android'] .title {
				top: calc(66 * var(--u));
				left: calc(80 * var(--u));
				right: calc(36 * var(--u));
				text-align: left;
				font-weight: 600;
				font-size: calc(21 * var(--u));
				transition: left 200ms ease;
			}

			.same-chat[data-page='list'] [data-target='android'] .title {
				left: calc(38 * var(--u));
			}

			.same-chat .tab {
				top: calc(26 * var(--u));
				left: calc(48 * var(--u));
				width: calc(150 * var(--u));
				font-size: calc(14 * var(--u));
				font-weight: 600;
			}

			.same-chat .address {
				top: calc(62 * var(--u));
				left: calc(150 * var(--u));
				width: calc(160 * var(--u));
				font-size: calc(13 * var(--u));
				opacity: 0.8;
			}

			.same-chat .back {
				pointer-events: auto;
				overflow: visible;
				top: calc(74 * var(--u));
				left: calc(32 * var(--u));
				width: calc(44 * var(--u));
				height: calc(44 * var(--u));
				padding: 0;
				border: 0;
				background: none;
				transition: opacity 200ms ease;
			}

			.same-chat [data-target='android'] .back {
				top: calc(62 * var(--u));
				left: calc(26 * var(--u));
			}

			.same-chat [data-target='web'] .back {
				top: calc(54 * var(--u));
				left: calc(24 * var(--u));
				width: calc(36 * var(--u));
				height: calc(36 * var(--u));
			}

			.same-chat .back > img:first-child {
				width: 100%;
			}

			.same-chat .back:disabled {
				opacity: 0;
				pointer-events: none;
			}

			.same-chat [data-target='web'] .back:disabled {
				opacity: 0.3;
			}

			.same-chat .back:focus-visible,
			.same-chat .row:focus-visible,
			.same-chat .composer:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
			}

			.same-chat .finger {
				position: absolute;
				left: 50%;
				top: 50%;
				width: calc(52 * var(--u));
				margin: calc(-26 * var(--u)) 0 0 calc(-26 * var(--u));
				opacity: 0;
				pointer-events: none;
			}

			.same-chat .row .finger {
				left: 40%;
			}

			.same-chat .name {
				position: absolute;
				left: 0;
				right: 0;
				bottom: 0;
				display: flex;
				gap: 0.35rem;
				align-items: center;
				justify-content: center;
				font-size: max(calc(20 * var(--u)), 0.8rem);
				font-weight: 700;
			}

			.same-chat .tick {
				width: max(calc(26 * var(--u)), 1.1rem);
			}

			.same-chat .same {
				font-weight: 500;
				opacity: 0.75;
			}

			@container (max-width: 560px) {
				.same-chat .devices {
					grid-template-columns: repeat(3, 74%);
					overflow-x: auto;
					scroll-snap-type: x mandatory;
					overscroll-behavior-x: contain;
					padding-bottom: 0.5rem;
				}

				.same-chat .device {
					scroll-snap-align: center;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.same-chat[data-beat='odd'] [data-by='no'] .finger[data-on='yes'] {
					animation: same-chat-press-odd 620ms ease-out both;
				}

				.same-chat[data-beat='even'] [data-by='no'] .finger[data-on='yes'] {
					animation: same-chat-press-even 620ms ease-out both;
				}

				.same-chat[data-beat='odd'] .tick {
					animation: same-chat-stamp-odd 380ms 300ms ease-out both;
				}

				.same-chat[data-beat='even'] .tick {
					animation: same-chat-stamp-even 380ms 300ms ease-out both;
				}
			}

			@keyframes same-chat-press-odd {
				0% { opacity: 0; scale: 1.5; }
				30% { opacity: 1; scale: 1; }
				60% { opacity: 1; scale: 0.92; }
				100% { opacity: 0; scale: 1; }
			}

			@keyframes same-chat-press-even {
				0% { opacity: 0; scale: 1.5; }
				30% { opacity: 1; scale: 1; }
				60% { opacity: 1; scale: 0.92; }
				100% { opacity: 0; scale: 1; }
			}

			@keyframes same-chat-stamp-odd {
				0% { opacity: 0; scale: 1.8; rotate: -20deg; }
				70% { opacity: 1; scale: 0.9; rotate: 4deg; }
				100% { opacity: 1; scale: 1; rotate: 0deg; }
			}

			@keyframes same-chat-stamp-even {
				0% { opacity: 0; scale: 1.8; rotate: -20deg; }
				70% { opacity: 1; scale: 0.9; rotate: 4deg; }
				100% { opacity: 1; scale: 1; rotate: 0deg; }
			}

			.same-chat .sr {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
				white-space: nowrap;
			}
		</style>
	</figure>
}
