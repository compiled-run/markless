import { Link } from '@markless/core/router';
import Sidebar from '../sidebar.tsrx';
import SiteNavbar from '../navbar/site-navbar.tsrx';
import ShowcaseMark from './showcase-mark.tsrx';
import ShowcaseSketch from './showcase-sketch.tsrx';
import ShowcaseStat from './showcase-stat.tsrx';
import { appView, findApp } from './view.ts';

export default function AppPage({ slug }: { readonly slug: string }) @{
	const app = findApp(slug);
	const view = app ? appView(app) : undefined;
	const stats = view ? view.stats : [];
	const links = view ? view.links : [];

	<div>
		<SiteNavbar pathname="/start/migrate" />
		<Sidebar pathname="/start/migrate" />
		@if (app && view) {
			<>
				<h1>{app.name}</h1>
				<p>
					{app.name + ' was built with ' + app.builtWith + '. Markless Migrate is moving it to Markless, and checks each page against the original before it goes live.'}
				</p>
				@if (app.links.preview) {
					<p class="row">
						<ShowcaseMark mark={{ sprite: 'play' }} />
						<span><a href={app.links.preview} target="_blank" rel="noopener">Try the Markless version</a> to see the port running.</span>
					</p>
				}
				<div class="hero wide">
					<ShowcaseSketch sketch={view.sketch} shot={app.shot} placement={view.placement} size="hero" alt={'The ' + app.name + ' port, served by Markless'} lift={false} />
				</div>
				<div class="hero narrow">
					<ShowcaseSketch sketch={view.phoneSketch} shot={app.shot} placement={view.phonePlacement} size="hero-phone" alt={'The ' + app.name + ' port, served by Markless'} lift={false} />
				</div>

				<h2 id="where-it-stands">Where it stands</h2>
				<ul class="rows">
					@for (const stat of stats; key stat.id) {
						<li>
							<ShowcaseStat stat={stat} dated={true} />
						</li>
					}
					@if (view.left) {
						<li class="row">
							<ShowcaseMark mark={view.left.mark} />
							<span>
								{view.left.text}
								<span class="on">{view.left.on}</span>
							</span>
						</li>
					}
				</ul>

				<h2 id="links">Links</h2>
				<ul class="rows">
					@for (const link of links; key link.id) {
						<li class="row">
							<ShowcaseMark mark={link.mark} />
							<a href={link.href}>{link.label}</a>
						</li>
					}
					@if (app.links.licence) {
						<li class="row">
							<ShowcaseMark mark={{ sprite: 'balance' }} />
							<span>{'The original is licensed ' + app.links.licence + '.'}</span>
						</li>
					}
				</ul>
			</>
		} @else {
			<h1>No app with that name</h1>
		}
		<p>
			<Link href="/start/migrate">Back to Migrate an app</Link>
		</p>
		<style>
			.hero {
				margin-block: var(--space-m) var(--space-l);
			}

			.narrow {
				display: none;
			}

			@media (max-width: 40rem) {
				.wide {
					display: none;
				}

				.narrow {
					display: block;
				}
			}

			.rows {
				padding-inline-start: 0;
				list-style: none;
			}

			.rows li {
				margin-block: 0.5em;
			}

			.rows li::before {
				content: none;
			}

			.row {
				display: grid;
				grid-template-columns: 1.45em minmax(0, 1fr);
				align-items: start;
			}

			.on {
				display: block;
				color: color-mix(in oklch, var(--ink) 60%, var(--paper));
				font-size: var(--step--1);
			}
		</style>
	</div>
}
