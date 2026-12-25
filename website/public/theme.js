// The stored theme lands on <html> as data-theme and can be 'system'. This
// resolves it against the OS and paints the result as a `dark` or `light`
// class, the only thing the CSS reads. Loaded synchronously in the head so
// the class lands before first paint; re-resolves on every later change.
(() => {
	const html = document.documentElement;
	const mq = matchMedia('(prefers-color-scheme: dark)');
	const paletteHref = document.currentScript?.dataset.inkPalette;
	// The faces live here, not in an @font-face: WebKit rebuilds those, and re-lays out every line of text, on each stylesheet added or removed.
	for (const face of JSON.parse(document.currentScript?.dataset.fonts ?? '[]'))
		document.fonts.add(new FontFace(face.family, face.source, face.descriptors));
	let palette;
	// The drawings' fixed-palette sheet matters only under <html data-ink>: it loads then, blocking first paint only if <body> has not started, or at idle so a later switch is instant.
	const usePalette = (on) => {
		if (!paletteHref || (!palette && on === undefined)) return;
		if (!palette) {
			palette = document.createElement('link');
			palette.rel = 'stylesheet';
			palette.href = paletteHref;
			if (on && !document.body) palette.setAttribute('blocking', 'render');
		}
		if (on !== undefined) palette.media = on ? 'all' : 'not all';
		if (!palette.isConnected) document.head.append(palette);
	};
	const paint = () => {
		const stored = html.getAttribute('data-theme');
		const dark = stored === 'dark' || (stored !== 'light' && mq.matches);
		html.classList.toggle('dark', dark);
		html.classList.toggle('light', !dark);
		// An image reads prefers-color-scheme from the system, so the examples' ink drawings take a fixed palette when the site's theme differs.
		if (dark === mq.matches) html.removeAttribute('data-ink');
		else html.setAttribute('data-ink', dark ? 'dark' : 'light');
		usePalette(dark !== mq.matches || (palette ? false : undefined));
		const seen = getComputedStyle(html).getPropertyValue('--paper-seen').trim();
		if (seen) for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.content = seen;
	};
	// Browser zoom changes devicePixelRatio; a grain tile that is not a whole 600 screen pixels shows as a plaid.
	const grain = () => {
		const tile = `${600 / devicePixelRatio}px`;
		const dpr = String(devicePixelRatio);
		if (html.style.getPropertyValue('--grain-tile') !== tile) html.style.setProperty('--grain-tile', tile);
		if (html.style.getPropertyValue('--grain-dpr') !== dpr) html.style.setProperty('--grain-dpr', dpr);
	};
	// A trial switch for the Safari grain variants: ?grain=a..f turns one on for this tab; ?grain=off shows the page-tall SVG grain.
	try {
		const asked = new URLSearchParams(location.search).get('grain');
		if (asked) sessionStorage.setItem('grain', asked);
		const trial = sessionStorage.getItem('grain');
		if (trial === 'a' || trial === 'b' || trial === 'c' || trial === 'd' || trial === 'e' || trial === 'f' || trial === 'g') html.dataset.grain = trial;
		// Desktop Safari draws SVG noise two device pixels to a speck; the pre-drawn tiles of f match Chromium. Older Safari cannot move a fixed layer with the scroll, so it keeps the page-tall grain.
		else if (!trial && CSS.supports('font: -apple-system-body') && CSS.supports('animation-timeline: scroll()') && matchMedia('(pointer: fine)').matches) html.dataset.grain = 'f';
		const menu = new URLSearchParams(location.search).get('menufix');
		if (menu) sessionStorage.setItem('menufix', menu);
		const fix = sessionStorage.getItem('menufix');
		if (fix && fix !== 'off') html.dataset.menufix = fix;
		const cv = new URLSearchParams(location.search).get('cv');
		if (cv) sessionStorage.setItem('cv', cv);
		const skip = sessionStorage.getItem('cv');
		if (skip && skip !== 'off') html.dataset.cv = skip;
		const masks = new URLSearchParams(location.search).get('masks');
		if (masks) sessionStorage.setItem('masks', masks);
		const laid = sessionStorage.getItem('masks');
		if (laid && laid !== 'off') html.dataset.masks = laid;
	} catch {}
	paint();
	grain();
	// The switch's own handler waits on the runtime's first wake; painting from the press keeps a first tap instant.
	const flip = (event) => {
		const button = event.target instanceof Element ? event.target.closest('[data-theme-toggle]') : null;
		const to = button?.getAttribute('data-theme-toggle');
		if (to !== 'dark' && to !== 'light') return;
		html.dataset.themeSwitching = '';
		html.setAttribute('data-theme', to);
	};
	// Safari leaves about 50 ms between a mouse's release and its click. A touch is left to its click: its click lands on the button that has just swapped in, which would flip the theme straight back.
	addEventListener('pointerup', (event) => event.button === 0 && event.pointerType !== 'touch' && flip(event), true);
	addEventListener('click', flip, true);
	mq.addEventListener('change', paint);
	addEventListener('load', () => (window.requestIdleCallback ?? setTimeout)(() => usePalette(palette ? undefined : false)));
	addEventListener('resize', grain);
	// The ?cv=1 trial: Back restores a scroll offset, which an estimated height above it would shift once the real one lands.
	addEventListener('popstate', () => html.dataset.cv && html.setAttribute('data-cv-measure', ''));
	// Client navigation rewrites the server-set attributes, dropping the painted class and the tile size.
	new MutationObserver(() => {
		paint();
		grain();
	}).observe(html, { attributeFilter: ['data-theme', 'class', 'style'] });
})();

// A deploy removes the build a page came from: when one of its own code files answers 404, an open or restored page can load no more code, so it reloads once.
(() => {
	const KEY = 'markless-stale-build';
	let checking = false;
	const check = async (url) => {
		if (checking || !url?.startsWith(`${location.origin}/`)) return;
		checking = true;
		try {
			// Offline or a blocked request fails the same way; only the server saying the file is gone means a newer build.
			if ((await fetch(url, { method: 'HEAD', cache: 'no-store' })).status !== 404) return;
			// The same file still missing after a reload is a broken build, not an old page.
			if (sessionStorage.getItem(KEY) === url) return;
			sessionStorage.setItem(KEY, url);
			location.reload();
		} catch {
		} finally {
			checking = false;
		}
	};
	addEventListener('error', (event) => {
		const failed = event.target;
		if (failed instanceof HTMLScriptElement) check(failed.src);
		else if (failed instanceof HTMLLinkElement && failed.rel !== 'icon') check(failed.href);
	}, true);
	// A failed import() names its file in Chromium and Firefox; Safari names nothing, so a file the page itself preloads stands in.
	addEventListener('unhandledrejection', (event) => {
		if (!(event.reason instanceof TypeError)) return;
		check(event.reason.message.match(/https?:\S+/)?.[0] ?? document.querySelector('link[rel="modulepreload"]')?.href);
	});
})();
