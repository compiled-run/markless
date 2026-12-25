import { Link } from '@markless/core/router';
import { asset } from '../../../site-base.ts';

const scenes = [
	{ path: '/_reading-variants', art: 'catch', title: 'Midnight catch' },
	{ path: '/_reading-2', art: 'scoops', title: 'One more scoop' },
	{ path: '/_reading-3', art: 'band', title: 'The bog choir' },
	{ path: '/_reading-4', art: 'visitors', title: 'Unidentified flying cow' },
	{ path: '/_reading-5', art: 'train', title: 'The last train' },
	{ path: '/_reading-6', art: 'photo', title: 'Say boo!' },
] as const;

export default function ReadingExamples() @{
	<nav id="reading-examples" aria-label="Reading a .tsrx file playgrounds">
		<strong>Pick a scene.</strong>
		<span>In the playground, tap the picture to see and hear what changes.</span>
		<div>
			@for (const scene of scenes; key scene.art) {
				<Link href={scene.path}>
					<img src={asset('examples/ink/reading-' + scene.art + '.svg')} loading="lazy" alt="" />
					<span>{scene.title}</span>
				</Link>
			}
		</div>
		<style>
			nav {
				scroll-margin-block-start: 8rem;
				margin-block: 1.6em;
				padding-block: 1em;
				border-block: 1px dashed var(--muted-ink);
			}

			strong {
				margin-inline-end: .35em;
			}

			div {
				display: grid;
				grid-template-columns: repeat(3, minmax(0, 1fr));
				gap: 1em .6em;
				margin-top: .8em;
				font-size: var(--step--1);
			}

			a {
				display: grid;
				justify-items: center;
				align-content: start;
				text-align: center;
				text-wrap: balance;
				color: inherit;
				text-decoration: none;
			}

			img {
				display: block;
				width: min(100%, 9em);
				aspect-ratio: 320 / 216;
				object-fit: cover;
				object-position: right;
			}

			a span {
				text-decoration: underline;
				text-underline-offset: .16em;
			}

			a:is(:hover, :focus-visible) span {
				background: var(--yellow);
				color: var(--on-accent);
			}

			@media (max-width: 36rem) {
				div {
					grid-template-columns: repeat(2, minmax(0, 1fr));
				}
			}
		</style>
	</nav>
}
