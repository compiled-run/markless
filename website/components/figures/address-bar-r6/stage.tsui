// A playground's result pane at its real width, under the end of the notebook's header row, with a scene below the take's address strip.
import type { Children } from '@markless/core';
import { lucide } from '@markless/ui';
import type { Scene } from './address.ts';

export default function Stage({ scene, dark, children }: { readonly scene: Scene; readonly dark: boolean; readonly children?: Children }) @{
	<div class={dark ? 'stage theme-dark' : 'stage'}>
		<div class="head" aria-hidden="true">
			<lucide.rotatecw />
			<lucide.undo2 />
			<lucide.hash />
			<lucide.pencil />
			<lucide.maximize />
		</div>
		<div class="result">
			{children}
			@if (scene === 'field') {
				<div class="field">
					<i class="doll" />
					<b class="song">Green light…</b>
				</div>
			} @else {
				<p class="plain">
					<b>Round 2</b>
					Everyone still standing plays again.
				</p>
			}
		</div>
		<style>
			.stage {
				--head: 3.1rem;
				--rule: color-mix(in oklch, var(--ink) 45%, transparent);
				width: min(100%, 335px);
				background: var(--paper);
				color: var(--ink);
				font-family: 'Shantell Sans', system-ui, sans-serif;
			}

			.head {
				display: flex;
				justify-content: flex-end;
				align-items: center;
				gap: 1rem;
				height: var(--head);
				padding-inline-end: 0.6rem;
				border-bottom: 2px dashed var(--rule);
				box-sizing: border-box;
			}

			.head svg {
				width: 1.5rem;
				height: 1.5rem;
				stroke-width: 2.3;
			}

			.result {
				position: relative;
				display: flex;
				flex-direction: column;
				gap: 0.6rem;
				padding: 0 0.35rem 0.6rem;
				border-left: 2px dashed var(--rule);
			}

			.field {
				container-type: inline-size;
				position: relative;
				aspect-ratio: 200 / 130;
				overflow: clip;
				background: url(/examples/ink/links-rlgl-field.light.svg) 0 0 / 100% auto no-repeat;
			}

			.field > * {
				position: absolute;
				margin: 0;
			}

			.doll {
				left: 36.3cqw;
				top: 3.4cqw;
				width: 27.4cqw;
				height: 48cqw;
				background: url(/examples/ink/links-rlgl-doll.light.svg) 0 0 / 300% 100% no-repeat;
			}

			.song {
				left: 2cqw;
				top: 5cqw;
				width: 34cqw;
				height: 16cqw;
				padding-right: 4.5cqw;
				box-sizing: border-box;
				background: url(/examples/ink/links-rlgl-bubble.light.svg) 0 0 / 200% 100% no-repeat;
				color: var(--on-accent);
				font-size: 4cqw;
				line-height: 14.5cqw;
				text-align: center;
				white-space: nowrap;
			}

			.theme-dark .field,
			html.dark .field {
				background-image: url(/examples/ink/links-rlgl-field.dark.svg);
			}

			.theme-dark .doll,
			html.dark .doll {
				background-image: url(/examples/ink/links-rlgl-doll.dark.svg);
			}

			.theme-dark .song,
			html.dark .song {
				background-image: url(/examples/ink/links-rlgl-bubble.dark.svg);
			}

			.plain {
				display: grid;
				gap: 0.3rem;
				margin: 0;
				padding: 1.4rem 1rem 2.6rem;
				font-size: var(--step-0);
			}

			.plain b {
				font-size: var(--step-2);
				line-height: 1.1;
			}
		</style>
	</div>
}
