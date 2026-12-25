# Docs sounds

Each docs page keeps its sounds in its own file here, named for its path: `/concepts/state` is `concepts-state.ts`, `/build/elements` is `build-elements.ts`, and a route served by an `index.mdx` is named for its route too: `/reference` is `reference.ts`, and `/` is `home.ts`. `site.ts` holds sounds for every page, such as the navbar's. `index.ts` collects the files; add a new page's file there once. `../sound-listener.ts` hears the presses and moments, and `../sound.ts` plays them.

A file exports its page and its entries:

```ts
import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/build/elements',
	sounds: [
		{ control: '.table .plunger', ui: THINGS.springSnap },
		{ control: '.table .flip', fx: 'flipper', take: 'a', example: 'pinball' },
	],
} satisfies PageSounds;
```

`control` is a CSS selector the example's rendered markup already has: its root class and the part's class, role or attribute. Entries only sound on their own page.

## What plays by default

Inside examples and figures, a press is silent unless something says otherwise:

- a `ui` entry for the control plays that Button Sounds recording;
- a designed-sound entry with a `take` plays that take;
- a `data-sound` attribute in the markup plays that recording;
- with none of those, a real `<button>` or `<input>` drawn as a control plays the plain click: a native checkbox or radio, a label on its face, or a border or fill.

A link (`a[href]`) in an example plays only an entry that names it, by pointer or Enter, never Space.

A drawn character, object or scene stays silent until it has an entry with a chosen take: a button that is only a picture, a pictured thing with a caption (an image covering half of it), or a scene-sized hit area. A drawn control the fallback cannot see, such as an SVG `role="button"` group, gets a `ui` entry. Docs chrome outside examples keeps its own sounds.

## UI controls

Things that look like buttons or controls play one of Josh Comeau's Button Sounds. `things.ts` names the shared ones.

```ts
{ control: '.lift button', ui: THINGS.liftButton }
```

A toggle can sound different when turned off:

```ts
{ control: '.feed .like', ui: THINGS.toggleOn, undo: { when: ':checked', sound: THINGS.toggleOff } }
```

A slider sounds on every step its value takes, by pointer or key, instead of on the press; `volume` trims a UI sound too:

```ts
{ control: '.weather input[type="range"]', ui: 'hi75-knob', volume: 0.4, steps: true }
```

A keypad can click for each typed character too:

```ts
{ control: '.safe button', ui: THINGS.keypadKey, typed: '.safe' }
```

A control that must stay silent even though it looks like a button:

```ts
{ control: '.gauntlet [draggable="true"]', silent: true }
```

## Designed moments

`fx` names an event in `../soundboard/fx-takes.json`. `take` is the take the owner chose. An entry without `take` is a hook: silent on docs pages, played on the sound rounds, which force a take with `?fx=event:take`.

```ts
{ control: '.party .pinata', fx: 'pinata-whack', when: { attribute: 'style' }, example: 'pinata' }
```

`example` names the example or figure the sound round embeds, from `HEIGHTS` in `../soundboard/trials.tsrx`.

Every take has three variations; each play picks one at random, never the same twice in a row. To pool the variations of several takes, give a list:

```ts
{ control: '.claw [aria-busy="true"]', fx: 'claw-grab', take: ['a', 'c'], when: { attribute: 'aria-busy' } }
```

`volume` trims one moment's level against the others; 1 plays it as designed:

```ts
{ control: '.table .glow', fx: 'bumper', take: 'e', volume: 0.6, when: { attribute: 'style', every: true } }
```

## Triggers

With no `when`, a moment sounds on the press. A press sounds on pointer-down, and on key-down for Enter and Space on the control, so it is never later than the action it starts. It sounds even before the example's code has loaded, because the press itself has happened. A moment waits for the change it follows, so when the code loads late, the sound comes late with it, never before it.

Press:

```ts
{ control: '.party .girl', fx: 'pinata-swing', take: 'a' }
```

Extra keys that count as pressing the control while focus is in its example, by `KeyboardEvent.key` or `.code`:

```ts
{ control: '.table .flip.left', fx: 'flipper', take: 'a', keys: ['ShiftLeft', 'ArrowLeft'] }
```

Release, when the pointer or key comes up:

```ts
{ control: '.walkie .talk', fx: 'walkie-release', take: 'a', when: { release: true } }
```

Attribute change, while the element matches:

```ts
{ control: '.gift .lid[aria-expanded="true"]', fx: 'gift-lid', take: 'a', when: { attribute: 'aria-expanded' } }
```

Class change:

```ts
{ control: '.toaster.up', fx: 'toaster-pop', take: 'a', when: { attribute: 'class' } }
```

`replaced` ignores the attribute's first write, so a value appearing when an example's code wakes is not taken for a change:

```ts
{ control: '.table .ball[style="translate: 210px 277px;"]', fx: 'build-elements-pinball-drain', take: 'a', when: { attribute: 'style', replaced: true } }
```

Style change; `every` sounds on each write even when the value is the same, so the same bumper hit twice sounds twice:

```ts
{ control: '.table .glow', fx: 'bumper', take: 'e', when: { attribute: 'style', every: true } }
```

Element inserted; `settle` waits for its own animations to finish:

```ts
{ control: '.gauntlet .fist > i', fx: 'gem-set', take: 'b', when: { appears: true, settle: true } }
```

Element removed:

```ts
{ control: '.party .pinata', fx: 'pinata-pop', take: 'a', when: { leaves: true } }
```

Animation start, iteration or end; restarting the animation, for example by taking its class off and putting it back, sounds again:

```ts
{ control: '.quick-change .shadow', fx: 'curtain-quick-change', take: 'a', when: { animation: ['quick-change-shadow'], at: 'end' } }
```

Script animation: a script calling `element.animate()` on the control, with `duration` to pick one animation by its length in ms. The listener wraps `animate` in the example's own window, so it hears each animation as it starts, without polling:

```ts
{ control: '.safe .shut', fx: 'concepts-events-safe-rattle', take: 'a', when: { animate: true, duration: 350 } }
```

Text change, when the text is different from before; `every` sounds on each write of it, the same text included:

```ts
{ control: '.toy:has(.key.held) .tag', fx: 'windup-wind', take: 'a', when: { text: true } }
```

`textMatches`, on any trigger, sounds only when the element's text holds that string; `textIs` only when the trimmed text is exactly it:

```ts
{ control: '.table .award', fx: 'build-elements-pinball-sling', take: 'a', when: { text: true, every: true }, textIs: '+10' }
```

Hover: a mouse or pen entering `control`, once until it leaves, or keyboard focus landing on it visibly; never touch. Across the page, hover sounds come at most once every 120 ms, so a sweep over several things does not rattle. Only the navbar's menu cards use it, in `site.ts`; there is no generic hover sound:

```ts
{ control: '.site-navbar :is(.card, .menu-tile)[data-art="how"]', fx: 'site-menu-how-gears', take: 'a', when: { hover: true } }
```

No moment sounds before the reader's first gesture on the page: the browser holds audio until then and would play it late, so it is skipped, not saved.

Delay, on any trigger: `after` waits that many ms, and drops the sound if the element no longer matches by then:

```ts
{ control: '.party .pinata', fx: 'pinata-whack', take: 'a', when: { attribute: 'style', after: 77 } }
```

Reduced motion: `afterReduced` replaces `after` for readers who asked for reduced motion, and `motionOnly` keeps a sound that only goes with movement silent for them:

```ts
{ control: '.party .pinata', fx: 'pinata-whack', take: 'a', when: { attribute: 'style', after: 77, afterReduced: 0 } }
{ control: '.planes .plane', fx: 'whoosh-short', take: 'e', when: { animation: ['plane-fly'] }, motionOnly: true }
```

Loop start and stop: `loop` plays the take on repeat from the trigger while the element matches, and stops it when the element stops matching or leaves, on mute, when the page hides and on any route change. Each looping element is its own loop, so a re-run example never inherits one from the run before. Every loop fades in over 150 ms; `fadeOut` sets its stop fade in ms (30 when absent). Unmuting while a loop's condition still holds starts it again:

```ts
{ control: '.walkie .base-says[aria-busy="true"]', fx: 'walkie-wait', take: 'a', when: { attribute: 'aria-busy' }, loop: true }
```

A loop on an animation runs while one of its animations runs on the element: it starts when the animation starts, keeps going through its iterations, and stops when the animation ends or is cancelled. So footsteps stop when the legs stop and start again when they move:

```ts
{ control: '.corridor .knight', fx: 'concepts-async-corridor-steps', take: 'a', when: { animation: ['corridor-walk'] }, loop: true }
```

A loop can follow a position the example shows. `startAt` names an element in the same example whose value, or the number in its text, is where in the file the loop starts, in seconds, wrapping round the file. A press with `seek: { by }` jumps that event's running loop in the same example forward by that many seconds, wrapping round, with a 40 ms crossfade so there is no click. While nothing runs, the seek does nothing, and the next start picks up the shown position. A looping element keeps the same variation across pause and play, so a position means the same moment each time:

```ts
{ control: '.player .disc.spin', fx: 'concepts-state-player-bed', take: 'a', when: { attribute: 'class' }, loop: true, startAt: '.player progress' }
{ control: '.player button:nth-of-type(2)', fx: 'concepts-state-player-bed', when: { press: true }, seek: { by: 10 } }
```

Loop entries of one event on one element are one loop. When an attribute change moves the element from one entry's `control` to another's, the loop keeps playing and moves to the other entry's `volume` over 120 ms, so a level can follow a dial:

```ts
{ control: '.car-radio[style="--mhz:94.1"]', fx: 'build-storage-radio-static', take: 'a', volume: 0.4, when: { attribute: 'style' }, loop: true }
```

`hold` stops a loop that many ms after its last trigger, fading over `fade` ms, so a bed sounds while the reader works the example and then rests; a held loop does not start again on unmute. The `touch` trigger sounds when the reader presses, by pointer or by Enter or Space, an element matching its selector in the same example, so touching a control brings back what it plays even when nothing changes:

```ts
{ control: '.car-radio .knob[aria-valuenow="94.2"]', fx: 'build-storage-radio-jazz', take: 'a', when: { touch: '.car-radio .knob' }, loop: true, hold: { ms: 6000, fade: 1800 } }
```

A loop's file loads when the loop first starts, never ahead in the page's preload, so a long bed costs nothing until it plays. A recipe's `bitrate` (kbps, 128 when absent) lets a long quiet bed encode small.

`while` and `unless` gate any moment on what else is in the same example: it sounds only while an element matching `while` is there, and never while one matching `unless` is. A running loop stops as soon as the gate shuts or its element is hidden, and starts again on its next trigger:

```ts
{ control: '.corridor .knight', fx: 'concepts-async-corridor-steps', take: 'a', when: { animation: ['corridor-walk'] }, loop: true, unless: '.loading' }
```

## Choosing the variation from the screen

`variationFrom` picks the variation, counted from 1, by the text shown in the nearest element matching `selector`: the first `map` key that text holds wins. With no match, a random variation plays.

```ts
{
	control: '.walkie .base-says:not([aria-busy="true"])',
	fx: 'walkie-reply',
	take: 'a',
	when: { attribute: 'aria-busy' },
	variationFrom: { selector: '.base-says', map: { 'Roger.': 1, 'Copy that, over.': 2, 'Base here. Over.': 3 } },
}
```

## Loading

Each page loads only its own sheet: its entries, the ones every page has, and the names of the recordings they picked. The build writes the sheets from these files (`../../../tooling/press-script.ts`); following a link inside the site loads the next page's. The full list of takes, `../soundboard/fx-takes.json`, loads only for a take no page picked, as `?fx=` plays.

No recording loads before the reader's first sounding press on a page. Then, while the browser is idle, the page's picked takes, loops aside, load and decode, its own entries first and every-page ones last, until `PRELOAD_BYTES` in `../sound.ts` (512 KB) have loaded. So the first play of each later sound is not held up by its download.

## Checks

`../sound.test.ts` checks every entry's names, pages and takes. The boxes `../../../boxes/press-sounds-*.box.ts`, one per section of the site, share `press-sounds.ts`: it presses and releases every control, and makes every moment happen on its page, then again after the example's Run again and after leaving the page and coming back.

A moment tells the box how to make it happen with `check`: a selector to click, keys to press on an element, or a driver written in the box by name; `occurrences` is how many sounds of that event and take one run of the checks should give (1 when absent). Entries sounding the same event and take are counted together, and identical checks run once. A moment with no `check` and no driver named for its event is skipped with a warning.

```ts
{ control: '.curtain[data-phase="change"]', fx: 'concepts-async-curtain-wagon', take: 'a', when: { attribute: 'data-phase' }, check: { press: '.curtain button.control[data-sound]' } }
{ control: '.claw .glass', fx: 'concepts-async-claw-aim', take: 'a', when: { attribute: 'aria-valuenow' }, check: { keys: { on: '.claw .glass', press: ['ArrowLeft'] } } }
{ control: '.party .sweets', fx: 'build-elements-pinata-burst', take: 'a', when: { appears: true }, check: { driver: 'pinata-break' } }
```

Run the unit tests from `website/` with `pnpm test run <path>`, never with plain `vitest`: the two share a module cache, and a plain run leaves entries that break the next `pnpm test` run.
