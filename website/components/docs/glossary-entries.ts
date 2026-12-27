// The glossary's index: every word the site defines once, with its one meaning, a sketch or ink mark, and the pages that teach it. The page's own definitions come first; words only the term tooltips define use the tooltip's caption.
import type { ICONS } from './ink-icons.ts';

export interface GlossaryEntry {
	readonly key: number;
	/** The card's id, so /reference/glossary#state lands on it. */
	readonly id: string;
	readonly term: string;
	readonly icon: keyof typeof ICONS;
	/** One of the term tooltip's sketches, or empty for an ink mark instead. */
	readonly sketch: '' | 'elements' | 'events' | 'values' | 'instructions';
	/** The meaning as runs of prose, each followed by the code span after it (empty when none). */
	readonly parts: readonly { readonly key: number; readonly prose: string; readonly code: string }[];
	readonly usedIn: readonly { readonly href: string; readonly title: string }[];
}

export const ENTRIES: readonly GlossaryEntry[] = [
	{
		"id": "analyzer",
		"term": "analyzer",
		"icon": "lens",
		"sketch": "",
		"parts": [
			{
				"prose": "A tool that opens your app in a browser and checks how it runs.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/reference",
				"title": "Packages"
			}
		],
		"key": 0
	},
	{
		"id": "async-boundary",
		"term": "async boundary",
		"icon": "hourglass",
		"sketch": "",
		"parts": [
			{
				"prose": "An ",
				"code": "@try",
				"key": 0
			},
			{
				"prose": " block around slow data. ",
				"code": "@pending",
				"key": 1
			},
			{
				"prose": " shows while it loads, and ",
				"code": "@catch",
				"key": 2
			},
			{
				"prose": " shows if it fails.",
				"code": "",
				"key": 3
			}
		],
		"usedIn": [
			{
				"href": "/concepts/async",
				"title": "Async"
			}
		],
		"key": 1
	},
	{
		"id": "browser-only",
		"term": "browser-only",
		"icon": "phone",
		"sketch": "",
		"parts": [
			{
				"prose": "A page drawn in the browser by ",
				"code": "render()",
				"key": 0
			},
			{
				"prose": " from ",
				"code": "@markless/core",
				"key": 1
			},
			{
				"prose": ", with no finished HTML sent first, so it has no payload.",
				"code": "",
				"key": 2
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/the-big-idea",
				"title": "The big idea"
			}
		],
		"key": 2
	},
	{
		"id": "chunk",
		"term": "chunk",
		"icon": "folder",
		"sketch": "",
		"parts": [
			{
				"prose": "One of the few files the build packs a page's code into. It downloads with the page, and each part's code runs only when someone first uses that part.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/lazy-chunks",
				"title": "Lazy chunks"
			}
		],
		"key": 3
	},
	{
		"id": "compile",
		"term": "compile",
		"icon": "terminal",
		"sketch": "",
		"parts": [
			{
				"prose": "To turn your source files into the code that actually runs.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/compiler",
				"title": "The compiler"
			}
		],
		"key": 4
	},
	{
		"id": "compiler",
		"term": "compiler",
		"icon": "gear",
		"sketch": "",
		"parts": [
			{
				"prose": "The build step that reads your ",
				"code": ".tsui",
				"key": 0
			},
			{
				"prose": " files and cuts each one into small pieces, so a change runs only the piece that shows it.",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/compiler",
				"title": "The compiler"
			}
		],
		"key": 5
	},
	{
		"id": "component",
		"term": "component",
		"icon": "puzzle",
		"sketch": "",
		"parts": [
			{
				"prose": "A function in a ",
				"code": ".tsui",
				"key": 0
			},
			{
				"prose": " file whose body holds elements, written inside ",
				"code": "@{ }",
				"key": 1
			},
			{
				"prose": ".",
				"code": "",
				"key": 2
			}
		],
		"usedIn": [
			{
				"href": "/build/components",
				"title": "Components"
			},
			{
				"href": "/start/reading-tsui",
				"title": "Reading a .tsui file"
			}
		],
		"key": 6
	},
	{
		"id": "computed",
		"term": "computed",
		"icon": "funnel",
		"sketch": "",
		"parts": [
			{
				"prose": "A value from ",
				"code": "computed()",
				"key": 0
			},
			{
				"prose": ", worked out from other values and worked out again when they change.",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/concepts/computed",
				"title": "Computed"
			},
			{
				"href": "/how-it-works/state-graph",
				"title": "The state graph"
			}
		],
		"key": 7
	},
	{
		"id": "container",
		"term": "container",
		"icon": "modal",
		"sketch": "",
		"parts": [
			{
				"prose": "The element that holds one Markless app in a page, marked with ",
				"code": "data-async-container",
				"key": 0
			},
			{
				"prose": ". The app's HTML and its payload sit inside it.",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/payload",
				"title": "The payload"
			}
		],
		"key": 8
	},
	{
		"id": "diagnostic",
		"term": "diagnostic",
		"icon": "warning",
		"sketch": "",
		"parts": [
			{
				"prose": "A message from the compiler about your code, like an error or a warning. It names the line, its code, why it happened and a fix to try.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/tooling/diagnostics",
				"title": "Diagnostics"
			}
		],
		"key": 9
	},
	{
		"id": "direct-module",
		"term": "direct module",
		"icon": "box-arrow",
		"sketch": "",
		"parts": [
			{
				"prose": "What the compiler writes for a simple component: no props, no child components, no styles and no slow data. It builds its elements and updates their text itself, and brings only the few Markless helpers it uses.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/compiler",
				"title": "The compiler"
			}
		],
		"key": 10
	},
	{
		"id": "element-handle",
		"term": "element handle",
		"icon": "crosshair",
		"sketch": "",
		"parts": [
			{
				"prose": "A variable from ",
				"code": "element()",
				"key": 0
			},
			{
				"prose": " that points at one element on the page, so your code can call its functions, like ",
				"code": "play()",
				"key": 1
			},
			{
				"prose": " on a video.",
				"code": "",
				"key": 2
			}
		],
		"usedIn": [
			{
				"href": "/build/elements",
				"title": "Elements"
			}
		],
		"key": 11
	},
	{
		"id": "elements",
		"term": "elements",
		"icon": "shapes",
		"sketch": "elements",
		"parts": [
			{
				"prose": "The building blocks of a page: headings, text, buttons, inputs.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/start/reading-tsui",
				"title": "Reading a .tsui file"
			},
			{
				"href": "/tooling/testing",
				"title": "Testing"
			}
		],
		"key": 12
	},
	{
		"id": "events",
		"term": "events",
		"icon": "click",
		"sketch": "events",
		"parts": [
			{
				"prose": "What the browser tells your code when something happens, like a click, a tap or a key press.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/concepts/events",
				"title": "Events"
			}
		],
		"key": 13
	},
	{
		"id": "fallback-runtime",
		"term": "fallback runtime",
		"icon": "wrench",
		"sketch": "",
		"parts": [
			{
				"prose": "The full Markless code ",
				"code": "render()",
				"key": 0
			},
			{
				"prose": " uses for a component that is not simple enough for a direct module, like one with props, child components, styles or slow data.",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/compiler",
				"title": "The compiler"
			}
		],
		"key": 14
	},
	{
		"id": "host",
		"term": "host",
		"icon": "cloud-up",
		"sketch": "",
		"parts": [
			{
				"prose": "A service that keeps your app running on its computers, so anyone with the link can open it.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/router/deploying",
				"title": "Go live"
			}
		],
		"key": 15
	},
	{
		"id": "instructions",
		"term": "instructions",
		"icon": "list",
		"sketch": "instructions",
		"parts": [
			{
				"prose": "Lines that run in order, top to bottom, like let guests = state([]). Written inside @{ }.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/start/reading-tsui",
				"title": "Reading a .tsui file"
			}
		],
		"key": 16
	},
	{
		"id": "key",
		"term": "key",
		"icon": "tag",
		"sketch": "",
		"parts": [
			{
				"prose": "The value that tells each row of an ",
				"code": "@for",
				"key": 0
			},
			{
				"prose": " apart, as in ",
				"code": "key item.id",
				"key": 1
			},
			{
				"prose": ".",
				"code": "",
				"key": 2
			}
		],
		"usedIn": [
			{
				"href": "/concepts/lists",
				"title": "Lists"
			},
			{
				"href": "/tooling/diagnostics",
				"title": "Diagnostics"
			}
		],
		"key": 17
	},
	{
		"id": "markless-allow",
		"term": "markless-allow",
		"icon": "pencil",
		"sketch": "",
		"parts": [
			{
				"prose": "Write ",
				"code": "// markless-allow",
				"key": 0
			},
			{
				"prose": ", a warning's code and a reason on the line above to keep that warning on purpose. It cannot silence an error.",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/tooling/diagnostics",
				"title": "Diagnostics"
			}
		],
		"key": 18
	},
	{
		"id": "middleware",
		"term": "middleware",
		"icon": "gate",
		"sketch": "",
		"parts": [
			{
				"prose": "Code that runs before a page, so one file can check or change every request.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/router/middleware",
				"title": "Middleware"
			}
		],
		"key": 19
	},
	{
		"id": "multi-page-app",
		"term": "multi-page app",
		"icon": "map",
		"sketch": "",
		"parts": [
			{
				"prose": "An app built with ",
				"code": "@markless/router",
				"key": 0
			},
			{
				"prose": ", which turns a pages folder into an app: each file is one address, with links between them.",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/router/pages",
				"title": "Pages"
			},
			{
				"href": "/how-it-works/the-big-idea",
				"title": "The big idea"
			}
		],
		"key": 20
	},
	{
		"id": "native-host",
		"term": "native host",
		"icon": "shapes",
		"sketch": "",
		"parts": [
			{
				"prose": "An iPhone or Android phone that Markless builds your ",
				"code": ".tsui",
				"key": 0
			},
			{
				"prose": " files for. Markless's own tests run there, but you cannot build your own phone app yet.",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/native-targets",
				"title": "Native targets"
			}
		],
		"key": 21
	},
	{
		"id": "packing",
		"term": "packing",
		"icon": "brick",
		"sketch": "",
		"parts": [
			{
				"prose": "The production build step that packs the compiler's pieces into a few files, by what each page needs. It is on by default. Set ",
				"code": "packing: false",
				"key": 0
			},
			{
				"prose": " to turn it off.",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/lazy-chunks",
				"title": "Lazy chunks"
			}
		],
		"key": 22
	},
	{
		"id": "payload",
		"term": "payload",
		"icon": "envelope",
		"sketch": "",
		"parts": [
			{
				"prose": "The values written inside a page, so the browser starts from them without running your components first. ",
				"code": "markless/state",
				"key": 0
			},
			{
				"prose": " holds the values, and ",
				"code": "markless/view",
				"key": 1
			},
			{
				"prose": " says which element shows each one.",
				"code": "",
				"key": 2
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/payload",
				"title": "The payload"
			}
		],
		"key": 23
	},
	{
		"id": "prerender",
		"term": "prerender",
		"icon": "book",
		"sketch": "",
		"parts": [
			{
				"prose": "To make a page once, when you build, so every visitor gets the same file. Give the page ",
				"code": "prerender: true",
				"key": 0
			},
			{
				"prose": " in ",
				"code": "nitro.routeRules",
				"key": 1
			},
			{
				"prose": ".",
				"code": "",
				"key": 2
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/the-big-idea",
				"title": "The big idea"
			}
		],
		"key": 24
	},
	{
		"id": "preset",
		"term": "preset",
		"icon": "checklist",
		"sketch": "",
		"parts": [
			{
				"prose": "A named setting that shapes the build for one kind of host.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/router/deploying",
				"title": "Go live"
			}
		],
		"key": 25
	},
	{
		"id": "prop",
		"term": "prop",
		"icon": "fork",
		"sketch": "",
		"parts": [
			{
				"prose": "A value one component hands to another, written like an HTML attribute.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/build/components",
				"title": "Components"
			}
		],
		"key": 26
	},
	{
		"id": "resume",
		"term": "resume",
		"icon": "play",
		"sketch": "",
		"parts": [
			{
				"prose": "To carry on from the page as it arrived and its payload. The first press works at once, and your component does not run again.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/resuming",
				"title": "Resuming"
			}
		],
		"key": 27
	},
	{
		"id": "resumer",
		"term": "resumer",
		"icon": "bulb",
		"sketch": "",
		"parts": [
			{
				"prose": "The small script written into the page. It catches each press, even one made before your code arrives, and runs the code that press needs.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/resuming",
				"title": "Resuming"
			}
		],
		"key": 28
	},
	{
		"id": "route",
		"term": "route",
		"icon": "map",
		"sketch": "",
		"parts": [
			{
				"prose": "One address in your app, and the page file that answers it.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/router/pages",
				"title": "Pages"
			}
		],
		"key": 29
	},
	{
		"id": "scope",
		"term": "scope",
		"icon": "puzzle",
		"sketch": "",
		"parts": [
			{
				"prose": "Who shares one copy of a ",
				"code": "shared()",
				"key": 0
			},
			{
				"prose": " value: ",
				"code": "'app'",
				"key": 1
			},
			{
				"prose": " (the default, one for the whole app), ",
				"code": "'container'",
				"key": 2
			},
			{
				"prose": " (one per Markless app on the page), or ",
				"code": "'subtree'",
				"key": 3
			},
			{
				"prose": " (one per rendered component and what it holds).",
				"code": "",
				"key": 4
			}
		],
		"usedIn": [
			{
				"href": "/build/shared",
				"title": "Shared"
			}
		],
		"key": 30
	},
	{
		"id": "server-render",
		"term": "server render",
		"icon": "cloud-up",
		"sketch": "",
		"parts": [
			{
				"prose": "Writing a component's HTML before the page is shown, with ",
				"code": "renderToString()",
				"key": 0
			},
			{
				"prose": " from ",
				"code": "@markless/core",
				"key": 1
			},
			{
				"prose": ". The component runs once then, and never again in the browser.",
				"code": "",
				"key": 2
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/the-big-idea",
				"title": "The big idea"
			},
			{
				"href": "/how-it-works/resuming",
				"title": "Resuming"
			}
		],
		"key": 31
	},
	{
		"id": "shared",
		"term": "shared",
		"icon": "chain",
		"sketch": "",
		"parts": [
			{
				"prose": "Data from ",
				"code": "shared()",
				"key": 0
			},
			{
				"prose": " that many components reach without props.",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/build/shared",
				"title": "Shared"
			}
		],
		"key": 32
	},
	{
		"id": "slug",
		"term": "slug",
		"icon": "ruler",
		"sketch": "",
		"parts": [
			{
				"prose": "The readable part of an address that names one item, like hello-world in /blog/hello-world.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/router/links",
				"title": "Links"
			}
		],
		"key": 33
	},
	{
		"id": "state",
		"term": "state",
		"icon": "jar",
		"sketch": "",
		"parts": [
			{
				"prose": "A value from ",
				"code": "state()",
				"key": 0
			},
			{
				"prose": " that you read and write as a plain variable, like ",
				"code": "guests",
				"key": 1
			},
			{
				"prose": ".",
				"code": "",
				"key": 2
			}
		],
		"usedIn": [
			{
				"href": "/concepts/state",
				"title": "State"
			},
			{
				"href": "/how-it-works/state-graph",
				"title": "The state graph"
			}
		],
		"key": 34
	},
	{
		"id": "state-graph",
		"term": "state graph",
		"icon": "graph",
		"sketch": "",
		"parts": [
			{
				"prose": "The map of which computed values and which page updates read each piece of state.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/state-graph",
				"title": "The state graph"
			}
		],
		"key": 35
	},
	{
		"id": "storage",
		"term": "storage",
		"icon": "disk",
		"sketch": "",
		"parts": [
			{
				"prose": "State from ",
				"code": "storage()",
				"key": 0
			},
			{
				"prose": " that the browser keeps, so it is still there after a reload. It holds text.",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/build/storage",
				"title": "Storage"
			}
		],
		"key": 36
	},
	{
		"id": "stream",
		"term": "stream",
		"icon": "parcel",
		"sketch": "",
		"parts": [
			{
				"prose": "A page sent in parts, so the first part shows before the last part is ready.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/the-big-idea",
				"title": "The big idea"
			}
		],
		"key": 37
	},
	{
		"id": "streamed-render",
		"term": "streamed render",
		"icon": "parcel",
		"sketch": "",
		"parts": [
			{
				"prose": "Writing a page before it is shown and sending it in pieces with ",
				"code": "renderToStream()",
				"key": 0
			},
			{
				"prose": ", so the first part shows before slow parts are ready.",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/the-big-idea",
				"title": "The big idea"
			}
		],
		"key": 38
	},
	{
		"id": "symbol",
		"term": "symbol",
		"icon": "braces",
		"sketch": "",
		"parts": [
			{
				"prose": "One piece the compiler cuts from a file, like the function one button runs. Each has a number, as in ",
				"code": "symbol:0",
				"key": 0
			},
			{
				"prose": ".",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/how-it-works/compiler",
				"title": "The compiler"
			},
			{
				"href": "/how-it-works/lazy-chunks",
				"title": "Lazy chunks"
			}
		],
		"key": 39
	},
	{
		"id": "test-render",
		"term": "test render",
		"icon": "flask",
		"sketch": "",
		"parts": [
			{
				"prose": "Putting a component on a real page in a test, with ",
				"code": "render()",
				"key": 0
			},
			{
				"prose": " from ",
				"code": "@markless/vitest-browser",
				"key": 1
			},
			{
				"prose": ". ",
				"code": "renderSSR()",
				"key": 2
			},
			{
				"prose": " writes its HTML first, the way a page arrives.",
				"code": "",
				"key": 3
			}
		],
		"usedIn": [
			{
				"href": "/tooling/testing",
				"title": "Testing"
			}
		],
		"key": 40
	},
	{
		"id": "ts91001",
		"term": "TS91001",
		"icon": "typecheck",
		"sketch": "",
		"parts": [
			{
				"prose": "The error code your editor and type check show for a ",
				"code": ".tsui",
				"key": 0
			},
			{
				"prose": " file Markless cannot read, like one with a stray brace.",
				"code": "",
				"key": 1
			}
		],
		"usedIn": [
			{
				"href": "/contributing/dev-setup",
				"title": "Dev setup"
			}
		],
		"key": 41
	},
	{
		"id": "tsui",
		"term": "TSUI",
		"icon": "editor",
		"sketch": "",
		"parts": [
			{
				"prose": "The file format for components: TypeScript plus elements and ",
				"code": "@if",
				"key": 0
			},
			{
				"prose": ", ",
				"code": "@for",
				"key": 1
			},
			{
				"prose": " and ",
				"code": "@try",
				"key": 2
			},
			{
				"prose": " blocks.",
				"code": "",
				"key": 3
			}
		],
		"usedIn": [
			{
				"href": "/start/reading-tsui",
				"title": "Reading a .tsui file"
			},
			{
				"href": "/tooling/editor-setup",
				"title": "Editor setup"
			}
		],
		"key": 42
	},
	{
		"id": "values",
		"term": "values",
		"icon": "braces",
		"sketch": "values",
		"parts": [
			{
				"prose": "Anything that produces a result, like guests.length. Written inside { }.",
				"code": "",
				"key": 0
			}
		],
		"usedIn": [
			{
				"href": "/start/reading-tsui",
				"title": "Reading a .tsui file"
			}
		],
		"key": 43
	}
];

/** The A to Z rail: each letter and the card it jumps to, or empty when no word starts with it. */
export const LETTERS: readonly { readonly letter: string; readonly to: string }[] = [{"letter": "A", "to": "analyzer"}, {"letter": "B", "to": "browser-only"}, {"letter": "C", "to": "chunk"}, {"letter": "D", "to": "diagnostic"}, {"letter": "E", "to": "element-handle"}, {"letter": "F", "to": "fallback-runtime"}, {"letter": "G", "to": ""}, {"letter": "H", "to": "host"}, {"letter": "I", "to": "instructions"}, {"letter": "J", "to": ""}, {"letter": "K", "to": "key"}, {"letter": "L", "to": ""}, {"letter": "M", "to": "markless-allow"}, {"letter": "N", "to": "native-host"}, {"letter": "O", "to": ""}, {"letter": "P", "to": "packing"}, {"letter": "Q", "to": ""}, {"letter": "R", "to": "resume"}, {"letter": "S", "to": "scope"}, {"letter": "T", "to": "test-render"}, {"letter": "U", "to": ""}, {"letter": "V", "to": "values"}, {"letter": "W", "to": ""}, {"letter": "X", "to": ""}, {"letter": "Y", "to": ""}, {"letter": "Z", "to": ""}];
