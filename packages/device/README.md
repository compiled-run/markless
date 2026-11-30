# @markless/device

Phone features for Markless apps: connectivity, haptics, location, the camera, a microphone recorder, the share panel,
the Settings screen and the system sheet. You import them from one place, and the build decides what each one becomes:
on iOS and Android the phone does the work; on the web they do not exist and the build removes them.

```sh
npm install @markless/device
```

```tsrx
import { computed } from '@markless/core';
import { haptics, location, network, platform } from '@markless/device';

function Here() @{
	const here = computed(async () => location.current());
	@try {
		<p>{here.latitude}, {here.longitude}</p>
	} @pending {
		<p>Locating</p>
	} @catch (error) {
		<p>{error.name}</p>
	}
}

export default function App() @{
	<main>
		<button onClick={() => haptics.tap()}>{network.online ? 'Online' : 'Offline'}</button>
		@if (!platform.web) {
			<Here />
		} @else {
			<p>Open the app on your phone to see where you are.</p>
		}
	</main>
}
```

## What is in it

| Import       | What it does                                                                                               |
| ------------ | ---------------------------------------------------------------------------------------------------------- |
| `platform`   | `platform.ios`, `platform.android`, `platform.web`: which build this is, fixed when the app is built       |
| `network`    | `network.online`                                                                                           |
| `haptics`    | `haptics.tap()`                                                                                            |
| `location`   | `await location.current()` and `location.access`                                                           |
| `camera`     | `const cam = camera()`, shown with `<base.camera el={cam} />` from `@markless/ui`; `await cam.takePhoto()` |
| `recorder`   | `const rec = recorder()`; `rec.active = true` starts, `rec.clip` is the recording                          |
| `sharesheet` | `await sharesheet.open({ title, url })`                                                                    |
| `settings`   | `settings.open()` opens the app's page in the system Settings                                              |
| `native`     | `<native.sheet>`: the platform's own bottom sheet, with your markup inside                                 |

Every feature that needs permission has the same `access` field (`'unknown'`, `'granted'`, `'limited'`, `'denied'` or
`'blocked'`). Reading it never shows a prompt.

## On the web

`platform` is a value the build knows, so a `platform` check keeps one branch and drops the other. A use that needs an
answer (a location, a photo, `<native.sheet>`) must sit inside a `platform` check in the same component; anywhere else the
web build stops with an error that names the check to add. For the web side, use `drawer`, `modal` or a plain
`<dialog>`.

The package ships TypeScript source that your Markless build compiles, as `@markless/ui` does; a plain `node` script
cannot import it.

## Building for phones

This package is what your app code imports. Building and running an app on iOS and Android is not available outside the
Markless repository yet; until it is, a web build is the only build this package takes part in.

See the documentation at https://markless.dev and the source at https://github.com/compiled-run/markless.
