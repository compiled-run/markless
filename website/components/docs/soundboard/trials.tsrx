import fx from './fx-takes.json' with { type: 'json' };
import { listenForPresses, listenForUnlock, playSound, VOICES } from '../sound.ts';
import { homeOf, PAGES, PICKED_TAKES, SOUND_ENTRIES } from '../sounds/index.ts';
import Corridor from '../code/generated/concepts-async-1/block.tsrx';
import Walkie from '../code/generated/concepts-async-2/block.tsrx';
import Claw from '../code/generated/concepts-async-3/block.tsrx';
import Gauntlet from '../code/generated/concepts-state-8/block.tsrx';
import Player from '../code/generated/concepts-state-2/block.tsrx';
import Hand from '../code/generated/concepts-state-5/block.tsrx';
import Fishing from '../code/generated/concepts-state-9/block.tsrx';
import Toaster from '../code/generated/concepts-events-4/block.tsrx';
import Gift from '../code/generated/concepts-events-5/block.tsrx';
import Campfire from '../code/generated/concepts-computed-2/block.tsrx';
import Race from '../code/generated/concepts-lists-2/block.tsrx';
import Sorter from '../code/generated/concepts-lists-3/block.tsrx';
import QuickChange from '../code/generated/concepts-styling-1/block.tsrx';
import Pinata from '../code/generated/build-elements-1/block.tsrx';
import Pinball from '../code/generated/build-elements-2/block.tsrx';
import Doorway from '../code/generated/start-reading-tsrx-2/block.tsrx';
import Zipper from '../code/generated/index-1/block.tsrx';
import Rsvp from '../code/generated/start-reading-tsrx-1/block.tsrx';
import Fighters from '../code/generated/router-pages-1/block.tsrx';
import Review from '../code/generated/tooling-diagnostics-1/block.tsrx';
import Todo from '../code/generated/tooling-testing-1/block.tsrx';
import LevelAnatomy from '../../figures/computed/level/level-anatomy.tsrx';
import PlanesAnatomy from '../../figures/async2/planes/planes-anatomy.tsrx';
import CurtainAnatomy from '../../figures/async2/curtain/curtain-anatomy.tsrx';
import SourceAnatomy from '../../figures/payload/source-anatomy.tsrx';
import NumberThreeAnatomy from '../../figures/lists2/number-three/number-three-anatomy.tsrx';
import SnowGlobeAnatomy from '../../figures/styling/snow-globe/snow-globe-anatomy.tsrx';
import IntroAnatomy from '../../figures/intro/intro-anatomy.tsrx';
import Pool from '../../figures/home-build-round/pool.tsrx';
import Flight from '../../figures/home-flight/flight.tsrx';

/** The frame height that shows each example a sound round can embed whole, by the name a sound entry gives in `example`; `Example` renders it. */
const HEIGHTS = {
	'walkie': 900,
	'claw': 1000,
	'corridor': 1000,
	'level': 800,
	'gauntlet': 900,
	'player': 700,
	'hand': 900,
	'fishing': 900,
	'toaster': 900,
	'gift': 900,
	'campfire': 900,
	'race': 1000,
	'sorter': 1000,
	'quick-change': 900,
	'pinata': 900,
	'pinball': 1100,
	'doorway': 900,
	'review': 900,
	'todo': 800,
	'planes': 700,
	'curtain': 700,
	'payload': 700,
	'lineup': 700,
	'snow-globe': 800,
	'cup': 700,
	'pool': 590,
	'flight': 535,
	'zipper': 1150,
	'rsvp': 900,
	'fighters': 900,
} as const;

type ExampleName = keyof typeof HEIGHTS;

function Example({ name }: { readonly name: ExampleName }) @{
	@if (name === 'walkie') {
		<Walkie />
	} @else if (name === 'claw') {
		<Claw />
	} @else if (name === 'corridor') {
		<Corridor />
	} @else if (name === 'level') {
		<LevelAnatomy />
	} @else if (name === 'gauntlet') {
		<Gauntlet />
	} @else if (name === 'player') {
		<Player />
	} @else if (name === 'hand') {
		<Hand />
	} @else if (name === 'fishing') {
		<Fishing />
	} @else if (name === 'toaster') {
		<Toaster />
	} @else if (name === 'gift') {
		<Gift />
	} @else if (name === 'campfire') {
		<Campfire />
	} @else if (name === 'race') {
		<Race />
	} @else if (name === 'sorter') {
		<Sorter />
	} @else if (name === 'quick-change') {
		<QuickChange />
	} @else if (name === 'pinata') {
		<Pinata />
	} @else if (name === 'pinball') {
		<Pinball />
	} @else if (name === 'doorway') {
		<Doorway />
	} @else if (name === 'review') {
		<Review />
	} @else if (name === 'todo') {
		<Todo />
	} @else if (name === 'planes') {
		<PlanesAnatomy />
	} @else if (name === 'curtain') {
		<CurtainAnatomy />
	} @else if (name === 'payload') {
		<SourceAnatomy />
	} @else if (name === 'lineup') {
		<NumberThreeAnatomy />
	} @else if (name === 'snow-globe') {
		<SnowGlobeAnatomy />
	} @else if (name === 'cup') {
		<IntroAnatomy />
	} @else if (name === 'pool') {
		<Pool />
	} @else if (name === 'flight') {
		<Flight />
	} @else if (name === 'zipper') {
		<Zipper />
	} @else if (name === 'rsvp') {
		<Rsvp />
	} @else if (name === 'fighters') {
		<Fighters />
	}
}

// The rounds listed first on the index.
const LEAD = 'walkie';

type Designed = { readonly event: string; readonly auditionFirst?: string; readonly takes: readonly { readonly take: string; readonly says: string }[] };
const DESIGNED: readonly Designed[] = fx.events;

/** Each designed sound event in `fx-takes.json` or named in the table, with the example moments that play it. */
export const ROUNDS = [
	...new Set([...SOUND_ENTRIES.flatMap((entry) => ('fx' in entry ? [entry.fx] : [])), ...DESIGNED.map((event) => event.event)]),
]
	.sort((a, b) => Number(b.startsWith(LEAD)) - Number(a.startsWith(LEAD)))
	.map((event) => {
		const designed = DESIGNED.find((entry) => entry.event === event);
		const moments = SOUND_ENTRIES.filter((entry) => 'fx' in entry && entry.fx === event && entry.example);
		const examples = [...new Set(moments.map((entry) => ('example' in entry ? entry.example : '') as ExampleName))];
		return {
			event,
			takes: designed?.takes ?? [],
			first: designed?.auditionFirst,
			picked: PICKED_TAKES[event],
			page: moments[0] && homeOf(moments[0]),
			examples,
			height: examples.reduce((sum, name) => sum + (HEIGHTS[name] ?? 0), 0),
		};
	});

/** The rounds by the docs page their example is on, the page with the lead round first, then the ones no example plays. */
const BY_PAGE = [...new Set(ROUNDS.map((round) => round.page ?? ''))].map((page) => ({
	page,
	rounds: ROUNDS.filter((round) => (round.page ?? '') === page),
})).sort((a, b) => Number(a.page === '') - Number(b.page === ''));

// Trials hear every page, so an entry shared by several pages must only be registered once.
const shared = new Set(PAGES.flatMap(({ sounds }) => sounds));
const voices = { ...VOICES, entries: Array.from(shared, (entry) => ({ ...entry, page: '*' })) };
const pressScript = `(${listenForUnlock.toString()})(document);(${listenForPresses.toString()})(document, ${JSON.stringify(voices)});`;

/** Only the examples that play `event`, with the page's press listener and a sound hub of their own. */
export function Trial({ event }: { readonly event: string }) @{
	const round = ROUNDS.find((item) => item.event === event);
	<main class="sound-trial">
		<script>{pressScript}</script>
		<span data-sound-hub hidden onSoundpress={(press) => playSound(press.detail)} />
		@if (round && round.examples.length > 0) {
			@for (const name of round.examples; key name) {
				<Example name={name} />
			}
		} @else {
			<p>{'No example plays ' + event + ' yet.'}</p>
		}
		<style>
			.sound-trial {
				display: grid;
				gap: 2rem;
				padding: 1rem;
			}
		</style>
	</main>
}

/** One event's round: each take in a frame of the trial page with that take forced. */
export function Round({ event }: { readonly event: string }) @{
	const round = ROUNDS.find((item) => item.event === event);
	<article class="sound-round">
		@if (round && round.examples.length > 0) {
			<>
			<h1>{round.event + ': ' + round.takes.length + ' takes'}</h1>
			<p>
				<a href={round.page}>{'Back to ' + round.page}</a>
				{round.picked ? ' · picked: take ' + round.picked.toUpperCase() : ' · no take picked yet'}
				{round.first ? ' · audition take ' + round.first.toUpperCase() + ' first' : ''}
			</p>
			@if (round.takes.length === 0) {
				<p>No takes designed yet: the round fills in once they are in fx-takes.json.</p>
			}
			@for (const take of round.takes; key take.take) {
				<section>
					<h2>{'Take ' + take.take.toUpperCase() + ': ' + take.says}</h2>
					<iframe
						src={'/_sound-trial/' + round.event + '?fx=' + round.event + ':' + take.take}
						title={'Take ' + take.take.toUpperCase()}
						width="100%"
						height={String(round.height)}
						loading="lazy"
						frameborder="0"
					/>
				</section>
			}
			</>
		} @else {
			<>
				<h1>{event}</h1>
				<p>
					{'Not wired to an example yet. '}
					<a href="/_sound-rounds">All sound rounds</a>
				</p>
			</>
		}
		<style>
			.sound-round {
				max-inline-size: 72rem;
				margin-inline: auto;
				padding: 1rem;
			}
		</style>
	</article>
}

/** Every designed sound event by docs page, linked to its round, or listed as not wired yet. */
export function RoundIndex() @{
	<div class="sound-rounds">
		@for (const group of BY_PAGE; key group.page) {
			<section>
				<h2>{group.page || 'Not wired yet'}</h2>
				<ul>
					@for (const round of group.rounds; key round.event) {
						<li>
							@if (round.examples.length > 0) {
								<>
									<a href={'/_sound-variants/' + round.event}>{round.event}</a>
									{' (' + round.examples.join(', ') + ')'}
									{round.takes.length === 0 ? ', no takes designed yet' : ', ' + round.takes.length + ' takes'}
									{round.first ? ', audition take ' + round.first.toUpperCase() + ' first' : ''}
									{round.picked ? ', picked take ' + round.picked.toUpperCase() : ''}
								</>
							} @else {
								<span>{round.event + ': no example declared'}</span>
							}
						</li>
					}
				</ul>
			</section>
		}
	</div>
}
