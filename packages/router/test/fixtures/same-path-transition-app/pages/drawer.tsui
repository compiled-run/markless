import type { PageProps } from '@markless/router';

export default function DrawerPage({ url }: PageProps) @{
	<main>
		<style>
			.panel {
				transition: opacity 1s;
			}
			@starting-style {
				.panel:not([hidden]) {
					opacity: 0;
				}
			}
		</style>
		<a href="?open=1" data-open data-markless-router-scroll="manual">Open</a>
		<a href="/other" data-other>Other</a>
		<div class="panel" hidden={url.searchParams.get('open') === null}>Hello</div>
	</main>
}
