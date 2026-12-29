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
	// Paired OXC builds measured 1,482 -> 1,722: a press whose code a deploy removed loads the page again once, and a form or link goes where it leads.
	goneBuildFiles: 240,
	gzipCrossTerm: 3,
};

export const EVENT_ONLY_RESUMER_TARGET_BYTES = Object.values(EVENT_ONLY_RESUMER_ATTRIBUTION).reduce(
	(total, bytes) => total + bytes,
	0,
);
