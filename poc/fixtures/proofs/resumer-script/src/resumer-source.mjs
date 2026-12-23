// Gzip budget for the event-only inline resumer, which is serialized whole into
// every SSR document. Restated from the original 700 B, which was set against
// the toy source below (347 B gzip) before the shipped resumer carried a real
// payload protocol or the cold-gesture wakes.
//
// Each line is the marginal gzip cost of cutting that feature out of the shipped
// resumer and re-minifying: they do not sum exactly, because gzip shares context
// between them, and the cross term is the remainder.
export const EVENT_ONLY_RESUMER_ATTRIBUTION = {
	// Locator map, event-record map, one capture listener per event name, and the
	// single import promise the module is demanded through.
	core: 583,
	// Event names reachable only through a keyed repeat, an async-boundary arm
	// record set, or a branch arm, plus the hatch for rows minted after boot.
	nestedRecords: 172,
	// Focus and hover wakes: a first gesture must not wait on a demand load.
	coldGesturePrimers: 293,
	// One import promise per root, so resumed gestures reach the dispatch queue
	// in the order they fired.
	fireOrderImportPromise: 7,
	// Paired OXC builds measured 1,058 -> 1,090: gestures fired before boot are replayed.
	earlyEventReplay: 32,
	// Paired OXC builds measured 1,090 -> 1,104: elements the runtime commits after resume take events.
	lateCommittedElements: 14,
	// Paired OXC builds measured 1,104 -> 1,219: a followed link outside every repeat parent does not wake the page it leaves.
	navigationLinkGuard: 115,
	// Paired OXC builds measured 1,219 -> 1,229: resume locators keep the shell's DOM order after a default action or streamed arm moves it.
	shellCensus: 10,
	// Paired OXC builds measured 1,229 -> 1,298: the boot flags a page a script outside Markless changed before it woke and forwards its events unmatched; the resume module finds each host under its served parent.
	foreignDomCensus: 69,
	// Paired OXC builds measured 1,298 -> 1,312: the press walks the path the browser built, so a target an earlier listener took out still reaches its host.
	pressTimePath: 14,
	// Paired OXC builds measured 1,312 -> 1,329: a press whose host left the page with a redrawn ancestor is dropped.
	detachedHostDrop: 17,
	// Paired OXC builds measured 1,329 -> 1,384: the census counts only the page's elements between the start and end comments an author's element carries around them.
	pageMarkers: 55,
	// Paired OXC builds measured 1,384 -> 1,402: a handler failure the runtime already reported does not surface a second time as an unhandled rejection from the boot's listener.
	reportedFailureContainment: 18,
	// Paired OXC builds measured 1,402 -> 1,415: a failed resume import is dropped, so the next click or wake imports again.
	failedImportRetry: 13,
	// Paired OXC builds measured 1,415 -> 1,482: an event a host names a record for, received before the runtime starts, is recorded where a navigation waits for it, so its handler still runs.
	inlineEventRecord: 67,
	// Paired OXC builds measured 1,482 -> 1,529: the boot keeps the browser's own list of the parsed page's elements, so what code outside Markless adds, moves or takes out afterwards costs at most the part it touched. The overlay, visible and prerender boots share the same list and are smaller by more.
	servedElementList: 47,
	gzipCrossTerm: 3,
};

export const EVENT_ONLY_RESUMER_TARGET_BYTES = Object.values(EVENT_ONLY_RESUMER_ATTRIBUTION).reduce(
	(total, bytes) => total + bytes,
	0,
);

// The proof-of-concept source below stays gated on the budget it was written to.
export const POC_EVENT_ONLY_RESUMER_TARGET_BYTES = 700;

export function eventOnlyResumerSource() {
	return `(() => {
	let d = document;
	let r = d.currentScript.closest('[data-async]');
	let v = JSON.parse(r.querySelector('script[type="markless/view"]').textContent);
	let w = d.createTreeWalker(r, 1);
	let n = [r];
	let x;
	while ((x = w.nextNode())) n.push(x);
	v[0].map((t) =>
		r.addEventListener(
			t,
			async (e) => {
				let k = v[0].indexOf(e.type);
				for (let a = e.target; a && a !== r; a = a.parentElement) {
					let i = n.indexOf(a);
					let h = v[1].find((h) => h[0] === i && h[1] === k);
					if (h) {
						await (await import(v[2][h[2]]))[v[3][h[3]]]({
							event: e,
							element: a,
							root: r,
						});
						break;
					}
				}
			},
			1,
		),
	);
})();`;
}
