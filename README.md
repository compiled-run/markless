<p align="center">
  <img src="./docs/markless-mug.svg" alt="The Markless mug" width="150" />
</p>

<h1 align="center">Markless</h1>

<p align="center">
  <strong>Build for any device, the web way.</strong><br />
  Write elements, events and CSS in JavaScript. Markless compiles them for the web, and for iOS and Android as native views.
</p>

<p align="center">
  <a href="https://markless.dev">Docs</a> ·
  <a href="https://markless.dev/start/new-app">Create an app</a> ·
  <a href="https://markless.dev/start/migrate">Migrate an app</a> ·
  <a href="https://markless.dev/how-it-works">How it works</a>
</p>

## What it looks like

```tsx
import { computed, state } from '@markless/core';

export default function Order() @{
	let mugs = state(1);
	const total = computed(() => mugs * 4);

	<section>
		<p>Mugs: {mugs}</p>
		<p>Total: {total} dollars</p>
		<button onClick={() => mugs++}>Add a mug</button>
		@if (mugs > 3) {
			<p>That is a lot of coffee.</p>
		}
	</section>
}
```

- `@{ }` holds JavaScript statements, like `let mugs = state(1);`, followed by the elements to show.
- `{ }` inside the elements holds a JavaScript expression, like `{mugs}` or `{mugs * 4}`. When `mugs` changes, every spot that shows it, or `total`, changes too.
- Lines that start with `@` (`@if`, `@for`, `@switch`, `@try`) control which elements show.
- `mugs` is a plain `let`. You read it and assign to it like any variable.

[Reading a .tsui file](https://markless.dev/start/reading-tsui) walks through it line by line.

## What makes it different

**One way to build UI, designed for any device.** You write web-style elements, events and CSS. The compiler turns what a page shows into data (the state, the planned updates and where each lands) and keeps your event handlers as JavaScript. Any host that can draw that data can run your UI. The web ships today. On iOS and Android the same pages become native views, with no WebView, and are in active development.

**Decided at compile time, resumed on interaction.** The compiler works out ahead of time what each piece of your app needs, on the server, in the browser or on a future host. In the example above it already knows that a click on "Add a mug" updates two numbers, and that the coffee line appears once there are more than three mugs. Nothing is rediscovered when the page runs, and a piece of code resumes only when someone interacts with it. On our shadcn/ui port, the home page has run about a tenth of the original's JavaScript when it answers the first click, and answers that click 3 to 4x sooner on a 3G phone.

**Plain JavaScript values, nothing to mark up.** `mugs++`, `person.name = "Frank"` and `items.push(item)` just work, with no signals, stores or wrappers to write. During the build, Markless maps your whole project once, so each change updates only what shows it. Data fetching is an async `computed()`, and fetches that don't depend on each other start in parallel. That's also where the name comes from: there's nothing to mark.

**Bring your existing app.** [Markless Migrate](#migrate-an-existing-app) moves a site over one page at a time and proves each page matches the original first.

## Where it runs today

| Target | Status |
| --- | --- |
| Web: browser, server rendering, streaming, tests | Works today. This is what ships on npm. |
| iOS (UIKit) and Android (Views) | In development, not on npm yet. The compiler builds an app's `pages/` into native screens, and three sample apps run in the iOS simulator and the Android emulator. See [Native: iOS and Android](#native-ios-and-android). |
| macOS, Windows, Linux | Not started. [Help us get there.](https://markless.dev/contributing) |

## Native: iOS and Android

The same `.tsui` pages you write for the web build for phones. Nothing is drawn in a WebView.

- **Native views.** Each element becomes a platform view: UIKit on iOS, Android Views on Android. A `<button>` is a real button, text is the platform's text, and scrolling is the platform's scrolling.
- **Your handlers stay JavaScript.** The compiler turns what a page shows into data, and the phone runs only your event handlers, in a JavaScript engine with no browser around it.
- **Your CSS, laid out the way a browser would.** [Dragon](https://github.com/compiled-run/dragoncss) is a CSS engine written for this. It reads your stylesheets and works out flex, grid, text and paint on the phone, checked against Chrome. Dragon's engine is TypeScript translated to Swift and Kotlin, so each phone runs it natively.
- **Pages are screens.** The router's file-based routes become the native stack, with push, replace and Back.
- **The web is the reference.** Every native behaviour is compared with the same page in a browser. A screen counts only when it matches the web on both phones.
- **Device features.** `@markless/device` gives one set of calls for camera, location, haptics, connectivity and the system sheet, on the web, iOS and Android.
- **Components.** `@markless/ui` is being brought to phones unchanged, one family at a time.

What exists today:

- Three sample apps in [`packages/mobile/apps`](./packages/mobile/apps), written for the web first with public APIs only: notes (6 screens), shop (7) and check-in (5). They run on the iOS simulator and the Android emulator.
- A ladder of small proofs in [`packages/mobile/proofs`](./packages/mobile/proofs), each run on both platforms and compared with its web version.
- A speed budget that CI guards. A touch that changes no layout takes 2 to 4 ms at the median on a simulator. The target is 16 ms for every event, and page open and layout-changing touches are not there yet.

What is not there yet: a published package, a command that creates and runs a native app for you, measurements on real phones, and store builds. `@markless/mobile` is a private package in this repository until that work is proven.

## Quick start

```sh
npm create markless@latest
```

Every question has a default, so pressing Enter is fine. Then run `npm run dev` in the new folder and open `localhost:3000`. [Create an app](https://markless.dev/start/new-app) covers the rest, including production builds and deploying.

## Migrate an existing app

[Markless Migrate](https://github.com/compiled-run/markless-migrate) moves a web app to Markless one page at a time. Your coding agent rewrites a page. Then a checker opens the old page and the new one side by side and compares what people see, what search engines get, what screen readers get, how fast it loads, and how each control behaves when it is used. A page switches over only once it matches the original.

It is a preview. These are work-in-progress ports of public sites, not official ones. JavaScript the browser runs, before and after:

| Port | Original | Markless |
| --- | --- | --- |
| shadcn/ui docs, home page, up to the first answered click | 1,403 kB | 153 kB |
| Docusaurus website, page load, average of three pages | 665 kB | 100 kB |

On a 3G phone the same shadcn/ui home page answers its first click in 4.3 s instead of 14.9 s.

Measured in December 2026 with Markless 0.28.0 in Chromium, median of 5 runs, with the originals and the ports served from the same computer. The 3G phone is simulated. The three Docusaurus pages are the home page, the introduction and the installation guide.

More ports and their full reports: [markless.dev/start/migrate](https://markless.dev/start/migrate).

## Packages

| Package | What it is |
| --- | --- |
| [`@markless/core`](./packages/core) | What you write against: `state()`, `computed()`, `element()`, `shared()`, rendering, and the Vite plugin |
| [`@markless/router`](./packages/router) | File-based routes on [Nitro](https://nitro.build), with streaming server rendering and links that load the next page early |
| [`create-markless`](./packages/cli) | `npm create markless`, the app scaffolder |
| [`@markless/ui`](./packages/headless/components) | Headless, accessible components (work in progress) |
| [`@markless/mobile`](./packages/mobile) | iOS and Android: the native build, the UIKit and Android Views hosts, and the proofs (private, in development) |
| [`@markless/device`](./packages/device) | Camera, location, haptics, connectivity and the system sheet, the same calls on the web, iOS and Android (in development) |
| [`@markless/vitest-browser`](./packages/vitest-browser) | Test components in a real browser with Vitest |
| [`@markless/analyzer`](./packages/analyzer) | Browser QA checks, with an optional Playwright driver |
| [`@markless/compiler`](./packages/compiler), [`runtime`](./packages/runtime), [`web`](./packages/web), [`serializer`](./packages/serializer), [`bundler`](./packages/bundler) | The internals behind `@markless/core`. You don't import these directly. |

## Contributing

```sh
pnpm install
pnpm test
pnpm run typecheck
```

Start with [CONTRIBUTING.md](./CONTRIBUTING.md) for the workspace layout and [markless.dev/contributing](https://markless.dev/contributing) for the guided version. Agent rules live in [`.ruler/`](./.ruler/) and are generated into `AGENTS.md` and `CLAUDE.md` with `pnpm rules`.

For editor support, install [TSUI](https://marketplace.visualstudio.com/items?itemName=compiled.tsui) (`compiled.tsui`) in VS Code, and add the TypeScript 7 extension (`TypeScriptTeam.native-preview`) for types. Apps made with `npm create markless` come with the editor settings already in place.

## License

[MIT](./LICENSE)
