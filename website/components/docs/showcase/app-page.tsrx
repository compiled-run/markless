import { Link } from '@markless/core/router';
import Sidebar from '../sidebar.tsrx';
import SiteNavbar from '../navbar/site-navbar.tsrx';
import { asset } from '../../../site-base.ts';
import { appView, findApp } from './view.ts';

export default function AppPage({ slug }: { readonly slug: string }) @{
	const app = findApp(slug);
	const view = app ? appView(app) : undefined;
	const facts = view ? view.facts : [];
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
					<p>
						Try the Markless version: <a href={app.links.preview}>{view.previewHost}</a>.
					</p>
				}
				<img class="shot" src={asset(app.shot)} alt={'The ' + app.name + ' port, served by Markless'} width="800" height="500" decoding="async" />

				<h2 id="where-it-stands">Where it stands</h2>
				<ul>
					@for (const fact of facts; key fact.id) {
						<li>{fact.text}</li>
					}
				</ul>
				<p>{view.left}</p>

				<h2 id="links">Links</h2>
				<ul>
					@for (const link of links; key link.id) {
						<li>
							<a href={link.href}>{link.label}</a>
						</li>
					}
				</ul>
				@if (app.links.licence) {
					<p>{'The original is licensed ' + app.links.licence + '.'}</p>
				}
			</>
		} @else {
			<h1>No app with that name</h1>
		}
		<p>
			<Link href="/start/migrate">Back to Migrate an app</Link>
		</p>
		<style>
			.shot {
				display: block;
				width: 100%;
				height: auto;
			}
		</style>
	</div>
}
