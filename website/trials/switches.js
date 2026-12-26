// The owner's trials, only in the local docs (document.tsui): `?grain=a` turns one on for this tab, `?grain=off` turns it off. Runs after theme.js and before first paint; the styles are in switches.css.
(() => {
	const html = document.documentElement;
	/** What the address asks for, kept for the tab. */
	const asked = (name) => {
		try {
			const value = new URLSearchParams(location.search).get(name);
			if (value) sessionStorage.setItem(name, value);
			return sessionStorage.getItem(name);
		} catch {
			return null;
		}
	};
	// Safari grain, a to g; anything else, such as `off`, shows the page-tall SVG grain.
	const grain = asked('grain');
	if (/^[a-g]$/.test(grain)) html.dataset.grain = grain;
	else if (grain) delete html.dataset.grain;
	// menufix=1..4 each remove one suspect of the menu-card paint bug, masks=1 lays the torn edges end to end, cv=1 skips off-screen playgrounds.
	for (const name of ['menufix', 'masks', 'cv']) {
		const value = asked(name);
		if (value && value !== 'off') html.dataset[name] = value;
	}
	if (!html.dataset.cv) return;
	// Back restores a scroll offset, which an estimated height above it would shift once the real one lands.
	addEventListener('popstate', () => html.setAttribute('data-cv-measure', ''));
	// Drawing each skipped block once, idle and well after the page shows, keeps its real height from then on.
	const measure = () =>
		setTimeout(() => (window.requestIdleCallback ?? setTimeout)(() => {
			html.setAttribute('data-cv-measure', '');
			requestAnimationFrame(() => requestAnimationFrame(() => html.removeAttribute('data-cv-measure')));
		}), 600);
	document.addEventListener('marklessrouterrendered', measure);
	addEventListener('load', measure, { once: true });
})();
