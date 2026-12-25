// One error code's page: its plain title, the message as the terminal prints it, why it happens, the fix as a before and after, and related pages.
import { computed } from '@markless/core';
import { Link } from '@markless/core/router';
import Sidebar from '../sidebar.tsrx';
import SiteNavbar from '../navbar/site-navbar.tsrx';
import Sprite from '../../sprite.tsrx';
import CodeLines from './code-lines.tsrx';
import CodeName from './code-name.tsrx';
import Segments from './segments.tsrx';
import { errorIndex } from './errors-index.ts';
import { findError, loadError } from './lookup.ts';
import { AREAS } from './titles.ts';
import { SOURCE_REPO_URL, type ErrorEntry, type ErrorGuide } from './types.ts';

const SEVERITY: Readonly<Record<ErrorEntry['severity'], string>> = {
	error: 'error',
	warning: 'warning',
	info: 'info',
	'error-or-warning': 'error or warning',
};
const STAGE: Readonly<Record<ErrorEntry['stage'], readonly [string, string, string]>> = {
	compile: ['You see it when Markless turns your ', '.tsrx', ' files into JavaScript.'],
	build: ['You see it when Vite builds your app, or serves it while you work.', '', ''],
	runtime: ['You see it while a page runs.', '', ''],
};

const NO_GUIDE: ErrorGuide = { summary: '', what: [], how: [], example: [], before: [] };

/** Up to three other codes in the same area that have a written fix. */
function relatedTo(entry: ErrorEntry) {
	const group = errorIndex.groups.find((g) => g.area === entry.area);
	return (group ? group.codes : []).filter((code) => code.guided && code.code !== entry.code).slice(0, 3);
}

const ALL_CODES = errorIndex.groups.flatMap((group) => group.codes);
const COMMON = ['MARKLESS', 'NOT', 'THE', 'AND', 'FOR', 'HAS', 'NO'];

/** Up to three codes sharing the most words with a code that does not exist, for a misspelled or half-remembered one. */
function closest(code: string) {
	const wanted = code.toUpperCase().split(/[^A-Z0-9]+/).filter((word) => word.length > 2 && !COMMON.includes(word));
	return ALL_CODES.map((item) => ({ item, score: item.code.split('_').filter((word) => wanted.includes(word)).length }))
		.filter((match) => match.score > 0 && match.score >= Math.min(2, wanted.length))
		.sort((a, b) => b.score - a.score)
		.slice(0, 3)
		.map((match) => match.item);
}

export default function ErrorPage({ code }: { readonly code: string }) @{
	const loaded = computed(async () => {
		const wanted = code;
		return { entry: await loadError(wanted) };
	});
	const known = findError(code);
	const entry = computed(() => loaded.entry);
	const area = computed(() => AREAS[entry.area]);
	const printed = computed(() => entry.printed.join('\n'));
	const varies = computed(() => entry.printed.some((line) => /<\w+>/.test(line)));
	const guide = computed(() => entry.guide ?? NO_GUIDE);
	const suggestion = computed(() => entry.suggestion ?? '');
	const related = computed(() => relatedTo(entry));
	const sources = computed(() => entry.sources);
	const more = computed(() => entry.moreSources);
	const learn = computed(() => area.learn);
	const when = computed(() => STAGE[entry.stage]);
	const nearest = known ? [] : closest(code);

	<div class="error-page">
		<SiteNavbar pathname="/errors" />
		<Sidebar pathname="/errors" />
		@if (known) {
			@try {
				<>
					<p class="crumb">
						<Link href="/errors">Error codes</Link>
						<span aria-hidden="true">/</span>
						<a href={'/errors#' + entry.area}>{area.label}</a>
					</p>
					<h1>{entry.title}</h1>
					<p class="meta">
						<span class="code">
							<CodeName code={entry.code} />
						</span>
						<span class={'chip ' + entry.severity}>{SEVERITY[entry.severity]}</span>
						<span class="when">
							{when[0]}
							<code hidden={when[1] === ''}>{when[1]}</code>
							{when[2]}
						</span>
					</p>

					<h2 id="message">The message</h2>
					@if (printed) {
						<>
							<pre class="printed">
								<code>{printed}</code>
							</pre>
							@if (varies) {
								<p class="note">Each word in angle brackets stands for a detail from your code.</p>
							}
						</>
					} @else {
						<p>This error prints its code and nothing else.</p>
					}

					<h2 id="why">Why it happens</h2>
					@if (known.guide) {
						<p>
							<Segments parts={guide.what} />
						</p>
					} @else if (known.internal) {
						<p>Markless checks its own work as it builds and runs your app. This check failed, which means a bug in Markless, not in your code.</p>
					} @else if (known.why) {
						<p>{entry.why}</p>
					} @else {
						<p>{entry.description}</p>
					}

					<h2 id="fix">How to fix it</h2>
					@if (known.guide) {
						<>
							<p>
								<Segments parts={guide.how} />
							</p>
							@if (known.before) {
								<div class="pair">
									<div class="side">
										<p class="label broken">Before</p>
										<CodeLines lines={guide.before} />
									</div>
									<div class="side">
										<p class="label fixed">After</p>
										<CodeLines lines={guide.example} />
									</div>
								</div>
							} @else if (known.example) {
								<CodeLines lines={guide.example} />
							}
						</>
					} @else if (known.internal) {
						<p>
							<a href="https://github.com/compiled-run/markless/issues">Open an issue</a>
							<span> with the message above and the steps that cause it.</span>
						</p>
					} @else if (known.suggestion) {
						<p>{suggestion}</p>
					} @else {
						<p>
							<span>Read the message above: it names the value or file involved. If it does not help, </span>
							<a href="https://github.com/compiled-run/markless/issues">open an issue</a>
							<span> with the steps that cause it.</span>
						</p>
					}
					@if (known.allow) {
						<>
							<p>If you accept the warning on purpose, put this comment on the line above it:</p>
							<CodeLines lines={entry.allow ?? []} />
						</>
					}

					<h2 id="related">Related</h2>
					<ul class="related">
						@if (learn) {
							<li>
								<a href={learn.href}>{learn.title}</a>
							</li>
						}
						@for (const item of related; key item.code) {
							<li>
								<a href={'/errors/' + item.code}>{item.title}</a>
							</li>
						}
						<li>
							<Link href="/tooling/diagnostics">How to read a Markless error</Link>
						</li>
					</ul>
					<details class="sources">
						<summary>Markless source files that show it</summary>
						<ul>
							@for (const source of sources; key source.id) {
								<li>
									<a href={SOURCE_REPO_URL + '/' + source.file}>{source.file}</a>
								</li>
							}
						</ul>
						@if (more) {
							<p class="note">And {more} more files.</p>
						}
					</details>
				</>
			} @pending {
				<p class="note">Loading {code}...</p>
			}
		} @else {
			<div class="missing">
				<Sprite name="thought-bubble" size="3rem" />
				<h1>No error with that code</h1>
				<p>
					<span>Markless has no error called </span>
					<span class="code">
						<CodeName code={code} />
					</span>
					<span>. Check the spelling against the message you saw.</span>
				</p>
				@if (nearest.length) {
					<>
						<p>Did you mean one of these?</p>
						<ul class="related">
							@for (const item of nearest; key item.code) {
								<li>
									<a href={'/errors/' + item.code}>{item.title}</a>
									<span class="code near">
										<CodeName code={item.code} />
									</span>
								</li>
							}
						</ul>
					</>
				}
			</div>
		}
		<p class="back">
			<Link href="/errors">All error codes</Link>
		</p>

		<style>
			h1 {
				overflow-wrap: anywhere;
			}

			.crumb {
				display: flex;
				flex-wrap: wrap;
				gap: 0.4em;
				margin-bottom: var(--space-xs);
				opacity: 0.8;
			}

			.meta {
				display: flex;
				flex-wrap: wrap;
				gap: 0.4em 0.7em;
				align-items: baseline;
			}

			.code {
				font-family: var(--font-mono);
				font-size: 0.85rem;
				line-height: 1.4;
				overflow-wrap: break-word;
			}

			.chip {
				padding: 0 0.45em;
				border: 1.5px solid currentColor;
				border-radius: 5px 7px 6px 8px;
				font: 600 0.85rem/1.5 'Joy Elia', system-ui, sans-serif;
				letter-spacing: 0.05em;
			}

			.chip.error,
			.chip.error-or-warning {
				color: color-mix(in oklch, var(--pink) 55%, var(--ink));
			}

			.when {
				color: color-mix(in oklch, var(--ink) 75%, transparent);
			}

			.printed code {
				display: block;
				white-space: pre-wrap;
				text-indent: 2ch hanging each-line;
				overflow-wrap: anywhere;
			}

			.pair {
				display: grid;
				gap: var(--space-xs);
			}

			.side {
				min-width: 0;
			}

			.label {
				margin: 0 0 0.2rem;
				font-family: 'Joy Elia', system-ui, sans-serif;
				font-size: 1.05rem;
				letter-spacing: 0.05em;
			}

			.label.broken {
				color: color-mix(in oklch, var(--pink) 55%, var(--ink));
			}

			.related {
				padding-left: 1.2em;
			}

			.note {
				font-size: var(--step--1);
				opacity: 0.8;
			}

			.near {
				display: block;
				opacity: 0.75;
			}

			.sources {
				margin-top: var(--space-m);
			}

			.sources summary {
				cursor: pointer;
			}

			.sources a {
				overflow-wrap: anywhere;
			}

			.missing {
				margin-top: var(--space-l);
			}

			.back {
				margin-top: var(--space-l);
				padding-top: var(--space-s);
				border-top: 2px dashed var(--code-edge);
			}
		</style>
	</div>
}
