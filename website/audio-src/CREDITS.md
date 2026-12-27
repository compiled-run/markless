# Audio sources

Every raw file under `raw/`, where it came from and its licence. All are public domain (CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/); each pack's own `License.txt` sits beside its files. Nothing here is ripped from a show or a game, and nothing comes from Sonniss, Mixkit, Zapsplat, Pixabay or the BBC.

Kenney packs and Freesound recordings are CC0; the Button Sounds recordings are MIT (see below). Layers with no source file are synthesized by `scripts/audio/dsp.ts` (sine and square tones, swept-band noise, clicks, crackle, pitched partials).

`synth-radio/` is the car radio's own processing, made by its `make.ts`: two of the three static takes from oscillators and noise, and each station's muffled edge, cut from that station's real recordings listed under Internet Archive and Freesound below.

Each pack was fetched as one zip through the "Continue without donating" link on its page and unpacked into its own directory. "Used" marks the files a recipe in `recipes/` reads.

| File | Source | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- |
| `kenney-casino-audio/files/Audio/card-fan-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-endpoint-r6-3-out a, api-endpoint-r6-4-spill a |
| `kenney-casino-audio/files/Audio/card-fan-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-endpoint-r6-3-out a, api-endpoint-r6-4-spill a |
| `kenney-casino-audio/files/Audio/card-place-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pagesm-tarot-lay a, how-it-works-state-graph-mirror-card a, api-endpoint-r6-4-lay a, api-form-r6-6-land a |
| `kenney-casino-audio/files/Audio/card-place-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pagesm-tarot-lay a, how-it-works-state-graph-mirror-card a, api-endpoint-r6-3-lay a, api-endpoint-r6-3-rare a, api-endpoint-r6-4-lay a, api-form-r6-6-land a |
| `kenney-casino-audio/files/Audio/card-place-3.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pagesm-tarot-lay a, how-it-works-state-graph-mirror-card a, api-endpoint-r6-3-lay a, api-endpoint-r6-3-rare a, api-endpoint-r6-4-lay a, api-form-r6-6-land a |
| `kenney-casino-audio/files/Audio/card-place-4.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-endpoint-r6-3-lay a, api-endpoint-r6-3-rare a |
| `kenney-casino-audio/files/Audio/card-shove-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pagesm-tarot-back a, how-it-works-state-graph-robot-card a, api-endpoint-r6-3-sweep a, api-form-r6-6-out a, api-form-r6-2-slide a |
| `kenney-casino-audio/files/Audio/card-shove-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pagesm-tarot-back a, how-it-works-state-graph-robot-card a, api-endpoint-r6-3-sweep a, api-form-r6-6-out a, api-form-r6-2-slide a |
| `kenney-casino-audio/files/Audio/card-shove-3.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, how-it-works-state-graph-robot-card a, api-endpoint-r6-3-sweep a, api-form-r6-6-out a, api-form-r6-2-slide a |
| `kenney-casino-audio/files/Audio/card-shove-4.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | pagesm-tarot-back a |
| `kenney-casino-audio/files/Audio/card-shuffle.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/card-slide-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 || yes, pagesm-tarot-lift a, links-navigate-snl-snake a, api-endpoint-r6-4-slide a |
| `kenney-casino-audio/files/Audio/card-slide-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pagesm-tarot-lift a, links-navigate-snl-snake a, api-endpoint-r6-4-slide a |
| `kenney-casino-audio/files/Audio/card-slide-3.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pagesm-tarot-lift a, api-endpoint-r6-4-slide a |
| `kenney-casino-audio/files/Audio/card-slide-4.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-form-r6-6-drop a |
| `kenney-casino-audio/files/Audio/card-slide-5.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, links-navigate-snl-snake a |
| `kenney-casino-audio/files/Audio/card-slide-6.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-form-r6-6-drop a |
| `kenney-casino-audio/files/Audio/card-slide-7.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-form-r6-6-drop a |
| `kenney-casino-audio/files/Audio/card-slide-8.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/cards-pack-open-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | api-endpoint-r6-3-free a |
| `kenney-casino-audio/files/Audio/cards-pack-open-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | api-endpoint-r6-3-free a |
| `kenney-casino-audio/files/Audio/cards-pack-take-out-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | api-endpoint-r6-3-out a |
| `kenney-casino-audio/files/Audio/cards-pack-take-out-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | api-endpoint-r6-3-out a |
| `kenney-casino-audio/files/Audio/chip-lay-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, links-navigate-snl-hop a, links-navigate-snl-snake a, links-navigate-snl-ladder a, api-endpoint-r6-4-marker a |
| `kenney-casino-audio/files/Audio/chip-lay-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, links-navigate-snl-hop a, links-navigate-snl-snake a, links-navigate-snl-ladder a, api-endpoint-r6-4-marker a |
| `kenney-casino-audio/files/Audio/chip-lay-3.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, links-navigate-snl-hop a, links-navigate-snl-snake a, links-navigate-snl-ladder a, api-endpoint-r6-4-marker a |
| `kenney-casino-audio/files/Audio/chips-collide-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-casino-audio/files/Audio/chips-collide-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-casino-audio/files/Audio/chips-collide-3.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/chips-collide-4.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-casino-audio/files/Audio/chips-handle-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-endpoint-r6-4-rake a |
| `kenney-casino-audio/files/Audio/chips-handle-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-endpoint-r6-4-rake a |
| `kenney-casino-audio/files/Audio/chips-handle-3.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-endpoint-r6-4-rake a |
| `kenney-casino-audio/files/Audio/chips-handle-4.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/chips-handle-5.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/chips-handle-6.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/chips-stack-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-endpoint-r6-4-paid a |
| `kenney-casino-audio/files/Audio/chips-stack-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-endpoint-r6-4-paid a |
| `kenney-casino-audio/files/Audio/chips-stack-3.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-endpoint-r6-4-paid a |
| `kenney-casino-audio/files/Audio/chips-stack-4.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/chips-stack-5.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-casino-audio/files/Audio/chips-stack-6.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-casino-audio/files/Audio/dice-grab-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, links-navigate-snl-grab a |
| `kenney-casino-audio/files/Audio/dice-grab-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, links-navigate-snl-grab a |
| `kenney-casino-audio/files/Audio/dice-shake-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/dice-shake-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/dice-shake-3.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/dice-throw-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/dice-throw-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/dice-throw-3.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-casino-audio/files/Audio/die-throw-1.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, links-navigate-snl-roll a |
| `kenney-casino-audio/files/Audio/die-throw-2.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, links-navigate-snl-roll a |
| `kenney-casino-audio/files/Audio/die-throw-3.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, links-navigate-snl-roll a |
| `kenney-casino-audio/files/Audio/die-throw-4.ogg` | https://kenney.nl/assets/casino-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/highDown.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/highUp.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/laser1.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/laser2.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/laser3.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/laser4.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/laser5.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/laser6.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/laser7.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/laser8.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/laser9.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/lowDown.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/lowRandom.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/lowThreeTone.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/pepSound1.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/pepSound2.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/pepSound3.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/pepSound4.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/pepSound5.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaseJump1.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaseJump2.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaseJump3.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaseJump4.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaseJump5.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaserDown1.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaserDown2.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaserDown3.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaserUp1.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaserUp2.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaserUp3.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaserUp4.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaserUp5.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaserUp6.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/phaserUp7.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/powerUp1.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/powerUp10.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/powerUp11.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/powerUp12.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/powerUp2.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/powerUp3.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/powerUp4.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/powerUp5.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/powerUp6.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/powerUp7.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/powerUp8.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/powerUp9.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/spaceTrash1.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/spaceTrash2.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/spaceTrash3.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/spaceTrash4.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/spaceTrash5.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/threeTone1.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/threeTone2.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/tone1.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/twoTone1.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/twoTone2.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/zap1.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/zap2.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/zapThreeToneDown.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/zapThreeToneUp.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/zapTwoTone.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-digital-audio/files/Audio/zapTwoTone2.ogg` | https://kenney.nl/assets/digital-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/footstep_carpet_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/footstep_carpet_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/footstep_carpet_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/footstep_carpet_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/footstep_carpet_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/footstep_concrete_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/footstep_concrete_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/footstep_concrete_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/footstep_concrete_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/footstep_concrete_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/footstep_grass_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | links-routed-hop-run a |
| `kenney-impact-sounds/files/Audio/footstep_grass_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | links-routed-hop-run a, pagesm-net-miss a |
| `kenney-impact-sounds/files/Audio/footstep_grass_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | links-routed-hop-run a |
| `kenney-impact-sounds/files/Audio/footstep_grass_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | pagesm-net-miss a |
| `kenney-impact-sounds/files/Audio/footstep_grass_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | pagesm-net-miss a |
| `kenney-impact-sounds/files/Audio/footstep_snow_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/footstep_snow_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/footstep_snow_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/footstep_snow_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/footstep_snow_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/footstep_wood_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 || yes, pages-files-r6-3-step a |
| `kenney-impact-sounds/files/Audio/footstep_wood_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 || yes, pages-files-r6-3-step a |
| `kenney-impact-sounds/files/Audio/footstep_wood_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 || yes |
| `kenney-impact-sounds/files/Audio/footstep_wood_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 || yes, pages-files-r6-3-step a |
| `kenney-impact-sounds/files/Audio/footstep_wood_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 || yes |
| `kenney-impact-sounds/files/Audio/impactBell_heavy_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactBell_heavy_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactBell_heavy_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactBell_heavy_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactBell_heavy_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGeneric_light_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactGeneric_light_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactGeneric_light_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGeneric_light_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactGeneric_light_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGlass_heavy_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGlass_heavy_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGlass_heavy_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGlass_heavy_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGlass_heavy_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGlass_light_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactGlass_light_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactGlass_light_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGlass_light_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactGlass_light_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactGlass_medium_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGlass_medium_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGlass_medium_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGlass_medium_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactGlass_medium_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactMetal_heavy_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, how-it-works-state-graph-rocket-off a |
| `kenney-impact-sounds/files/Audio/impactMetal_heavy_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactMetal_heavy_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, how-it-works-state-graph-rocket-off a |
| `kenney-impact-sounds/files/Audio/impactMetal_heavy_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, how-it-works-state-graph-rocket-off a |
| `kenney-impact-sounds/files/Audio/impactMetal_heavy_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactMetal_light_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, how-it-works-state-graph-robot-card a, pages-files-r6-3-pan a |
| `kenney-impact-sounds/files/Audio/impactMetal_light_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactMetal_light_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, how-it-works-state-graph-robot-card a, pages-files-r6-3-pan a |
| `kenney-impact-sounds/files/Audio/impactMetal_light_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, how-it-works-state-graph-robot-card a, pages-files-r6-3-pan a |
| `kenney-impact-sounds/files/Audio/impactMetal_light_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactMetal_medium_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, how-it-works-state-graph-rocket-on a |
| `kenney-impact-sounds/files/Audio/impactMetal_medium_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactMetal_medium_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, how-it-works-state-graph-rocket-on a |
| `kenney-impact-sounds/files/Audio/impactMetal_medium_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactMetal_medium_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, how-it-works-state-graph-rocket-on a |
| `kenney-impact-sounds/files/Audio/impactMining_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | links-routed-mine-dig-rock a |
| `kenney-impact-sounds/files/Audio/impactMining_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactMining_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactMining_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | links-routed-mine-dig-rock a |
| `kenney-impact-sounds/files/Audio/impactMining_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | links-routed-mine-dig-rock a |
| `kenney-impact-sounds/files/Audio/impactPlank_medium_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPlank_medium_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 || yes |
| `kenney-impact-sounds/files/Audio/impactPlank_medium_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPlank_medium_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPlank_medium_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPlate_heavy_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactPlate_heavy_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactPlate_heavy_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactPlate_heavy_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactPlate_heavy_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPlate_light_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactPlate_light_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPlate_light_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPlate_light_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactPlate_light_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPlate_medium_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPlate_medium_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPlate_medium_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPlate_medium_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactPlate_medium_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPunch_heavy_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPunch_heavy_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPunch_heavy_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPunch_heavy_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactPunch_heavy_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactPunch_medium_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, router-api-routes-janken-shoot a |
| `kenney-impact-sounds/files/Audio/impactPunch_medium_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, router-api-routes-janken-shoot a |
| `kenney-impact-sounds/files/Audio/impactPunch_medium_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, router-api-routes-janken-shoot a |
| `kenney-impact-sounds/files/Audio/impactPunch_medium_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactPunch_medium_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactSoft_heavy_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pages-files-r6-3-flop a |
| `kenney-impact-sounds/files/Audio/impactSoft_heavy_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pages-files-r6-3-flop a |
| `kenney-impact-sounds/files/Audio/impactSoft_heavy_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pages-files-r6-3-flop a |
| `kenney-impact-sounds/files/Audio/impactSoft_heavy_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactSoft_heavy_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 || yes |
| `kenney-impact-sounds/files/Audio/impactSoft_medium_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pagesm-net-catch a, pages-files-r6-3-splat a |
| `kenney-impact-sounds/files/Audio/impactSoft_medium_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pagesm-net-catch a, pages-files-r6-3-splat a |
| `kenney-impact-sounds/files/Audio/impactSoft_medium_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pagesm-net-catch a, pages-files-r6-3-splat a |
| `kenney-impact-sounds/files/Audio/impactSoft_medium_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactSoft_medium_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactTin_medium_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactTin_medium_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactTin_medium_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactTin_medium_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactTin_medium_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactWood_heavy_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pages-catchall-r6-6-land a |
| `kenney-impact-sounds/files/Audio/impactWood_heavy_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pages-catchall-r6-6-land a |
| `kenney-impact-sounds/files/Audio/impactWood_heavy_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pages-catchall-r6-6-land a |
| `kenney-impact-sounds/files/Audio/impactWood_heavy_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-impact-sounds/files/Audio/impactWood_heavy_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-impact-sounds/files/Audio/impactWood_light_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-form-r6-6-drop a, pages-files-r6-3-lift a |
| `kenney-impact-sounds/files/Audio/impactWood_light_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pages-files-r6-3-out a |
| `kenney-impact-sounds/files/Audio/impactWood_light_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-form-r6-6-drop a, pages-files-r6-3-lift a |
| `kenney-impact-sounds/files/Audio/impactWood_light_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pages-files-r6-3-out a |
| `kenney-impact-sounds/files/Audio/impactWood_light_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, api-form-r6-6-drop a, pages-files-r6-3-lift a, pages-files-r6-3-out a |
| `kenney-impact-sounds/files/Audio/impactWood_medium_000.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 || yes, pages-files-r6-3-set a |
| `kenney-impact-sounds/files/Audio/impactWood_medium_001.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 || yes, pages-files-r6-3-set a |
| `kenney-impact-sounds/files/Audio/impactWood_medium_002.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 || yes, pages-files-r6-3-set a |
| `kenney-impact-sounds/files/Audio/impactWood_medium_003.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pages-catchall-r6-6-set a |
| `kenney-impact-sounds/files/Audio/impactWood_medium_004.ogg` | https://kenney.nl/assets/impact-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes, pages-catchall-r6-6-set a |
| `kenney-interface-sounds/files/Audio/back_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/back_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/back_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/back_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/bong_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/click_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/click_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/click_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/click_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/click_005.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/close_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/close_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/close_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/close_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/confirmation_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/confirmation_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | api2m-bubble-badge a |
| `kenney-interface-sounds/files/Audio/confirmation_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/confirmation_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/drop_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/drop_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/drop_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/drop_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/error_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/error_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/error_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/error_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/error_005.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/error_006.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/error_007.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/error_008.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/glass_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/glass_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-interface-sounds/files/Audio/glass_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-interface-sounds/files/Audio/glass_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-interface-sounds/files/Audio/glass_005.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-interface-sounds/files/Audio/glass_006.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/glitch_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/glitch_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/glitch_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/glitch_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/maximize_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/maximize_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/maximize_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/maximize_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/maximize_005.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/maximize_006.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/maximize_007.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/maximize_008.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/maximize_009.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/minimize_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/minimize_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/minimize_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/minimize_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/minimize_005.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/minimize_006.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/minimize_007.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/minimize_008.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/minimize_009.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/open_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/open_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/open_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/open_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/pluck_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/pluck_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/question_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/question_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/question_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/question_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/scratch_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/scratch_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/scratch_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/scratch_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/scratch_005.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/scroll_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/scroll_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/scroll_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/scroll_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/scroll_005.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/select_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-interface-sounds/files/Audio/select_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-interface-sounds/files/Audio/select_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/select_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/select_005.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/select_006.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/select_007.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-interface-sounds/files/Audio/select_008.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/switch_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/switch_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/switch_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/switch_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/switch_005.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/switch_006.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/switch_007.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/tick_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-interface-sounds/files/Audio/tick_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-interface-sounds/files/Audio/tick_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-interface-sounds/files/Audio/toggle_001.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/toggle_002.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/toggle_003.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-interface-sounds/files/Audio/toggle_004.ogg` | https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/click1.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-ui-audio/files/Audio/click2.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-ui-audio/files/Audio/click3.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-ui-audio/files/Audio/click4.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-ui-audio/files/Audio/click5.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-ui-audio/files/Audio/mouseclick1.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/mouserelease1.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/rollover1.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/rollover2.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/rollover3.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/rollover4.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/rollover5.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/rollover6.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch1.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch10.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch11.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch12.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-ui-audio/files/Audio/switch13.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-ui-audio/files/Audio/switch14.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 | yes |
| `kenney-ui-audio/files/Audio/switch15.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch16.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch17.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch18.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch19.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch2.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch20.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch21.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch22.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch23.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch24.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch25.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch26.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch27.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch28.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch29.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch3.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch30.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch31.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch32.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch33.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch34.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch35.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch36.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch37.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch38.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch4.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch5.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch6.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch7.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch8.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |
| `kenney-ui-audio/files/Audio/switch9.ogg` | https://kenney.nl/assets/ui-audio | Kenney (kenney.nl) | CC0 1.0 | 2026-11-24 |  |

## Freesound

Each recording's own Freesound page says Creative Commons 0. Freesound serves a preview MP3 of every sound without an account; these are those previews (the `-hq` MP3 linked from each page), not the original uploads, which need a login. Each was fetched into its own empty directory and copied to `raw/freesound/<id>/`. "Used" names the event and take that read it.

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/558396/558396.mp3` | owl_hooting_000102_0145S3 002-070 000-002 068-074.wav | https://freesound.org/people/Gerent/sounds/558396/ | Gerent | CC0 1.0 | 2026-11-28 | concepts-events-owl-wake a, build-shared-opener-owl-hoot a, router-pages-owl-post-huff a |
| `freesound/558397/558397.mp3` | owl_hooting_000102_0145S3 002-070 000-002 037-044.wav | https://freesound.org/people/Gerent/sounds/558397/ | Gerent | CC0 1.0 | 2026-11-28 | concepts-events-owl-wake a, build-shared-opener-owl-hoot a, router-pages-owl-post-huff a |
| `freesound/558398/558398.mp3` | owl_hooting_000102_0145S3 002-070 000-002 007-015.wav | https://freesound.org/people/Gerent/sounds/558398/ | Gerent | CC0 1.0 | 2026-11-28 | concepts-events-owl-wake a, build-shared-opener-owl-hoot a, router-pages-owl-post-huff a |
| `freesound/465697/465697.mp3` | Owl Hoot | https://freesound.org/people/Breviceps/sounds/465697/ | Breviceps | CC0 1.0 | 2026-11-28 | concepts-events-owl-wake b, build-shared-opener-owl-hoot b |
| `freesound/528623/528623.mp3` | Owl Slow Hoot | https://freesound.org/people/dandman3039/sounds/528623/ | dandman3039 | CC0 1.0 | 2026-11-28 | concepts-events-owl-wake c |
| `freesound/573771/573771.mp3` | screech_owl.wav | https://freesound.org/people/mael46/sounds/573771/ | mael46 | CC0 1.0 | 2026-11-28 | concepts-events-owl-sleep a |
| `freesound/702034/702034.mp3` | Eastern Screech Owl Voorheesville NY 7-49 PM.m4a | https://freesound.org/people/Phinster/sounds/702034/ | Phinster | CC0 1.0 | 2026-11-28 | concepts-events-owl-sleep b |
| `freesound/745208/745208.mp3` | Tawny owl hooting | https://freesound.org/people/Patrick_Corra/sounds/745208/ | Patrick_Corra | CC0 1.0 | 2026-11-28 | concepts-events-owl-sleep c |
| `freesound/686528/686528.mp3` | Abridged Rene Descartes Meditation 2.mp3 | https://freesound.org/people/KC3HUB/sounds/686528/ | KC3HUB | CC0 1.0 | 2026-11-27 | build-storage-radio-talk a |
| `freesound/785958/785958.mp3` | Pine Meadows-Speech Version 2025 | https://freesound.org/people/balloonhead/sounds/785958/ | balloonhead | CC0 1.0 | 2026-11-27 | build-storage-radio-talk c |
| `freesound/422529/422529.mp3` | rattle that E.wav | https://freesound.org/people/aceinet/sounds/422529/ | aceinet | CC0 1.0 | 2026-11-27 | build-storage-radio-country a |
| `freesound/8836/8836.mp3` | water bottle shake 8 (freak gurgle).wav | https://freesound.org/people/Churd-Tzu/sounds/8836/ | Churd-Tzu | CC0 1.0 | 2026-11-24 |  |
| `freesound/47646/47646.mp3` | End radio transmission | https://freesound.org/people/ReadeOnly/sounds/47646/ | ReadeOnly | CC0 1.0 | 2026-11-24 | walkie-send d |
| `freesound/51140/51140.mp3` | Curtains Textile Texture.wav | https://freesound.org/people/RutgerMuller/sounds/51140/ | RutgerMuller | CC0 1.0 | 2026-11-24 | curtain-quick-change c |
| `freesound/56268/56268.mp3` | Toaster_Up.wav | https://freesound.org/people/Q.K./sounds/56268/ | Q.K. | CC0 1.0 | 2026-11-24 | toaster-pop c |
| `freesound/63530/63530.mp3` | clap.wav | https://freesound.org/people/florian_reinke/sounds/63530/ | florian_reinke | CC0 1.0 | 2026-11-24 | snail-cheer a |
| `freesound/66397/66397.mp3` | wood_knock.wav | https://freesound.org/people/110110010/sounds/66397/ | 110110010 | CC0 1.0 | 2026-11-24 | error e, pages-files-r6-3-knock a |
| `freesound/72191/72191.mp3` | whip03.wav | https://freesound.org/people/snowflakes/sounds/72191/ | snowflakes | CC0 1.0 | 2026-11-24 | pinata-whack c |
| `freesound/84322/84322.mp3` | flipCard.wav | https://freesound.org/people/Splashdust/sounds/84322/ | Splashdust | CC0 1.0 | 2026-11-24 | card-discard c, concepts-events-gift-tag a, home-popup-rise a |
| `freesound/109400/109400.mp3` | finger snap 02.aiff | https://freesound.org/people/SoundCollectah/sounds/109400/ | SoundCollectah | CC0 1.0 | 2026-11-24 | snap e, snap f, snap i |
| `freesound/114682/114682.mp3` | whack01.mp3 | https://freesound.org/people/Qat/sounds/114682/ | Qat | CC0 1.0 | 2026-11-24 | pinata-whack d |
| `freesound/114683/114683.mp3` | whack02.mp3 | https://freesound.org/people/Qat/sounds/114683/ | Qat | CC0 1.0 | 2026-11-24 | pinata-whack d |
| `freesound/118816/118816.mp3` | Wind Up Toy.wav | https://freesound.org/people/lmbubec/sounds/118816/ | lmbubec | CC0 1.0 | 2026-11-24 | windup-walk a, windup-wind b, build-components-toys-release a, build-components-toys-stop a |
| `freesound/119107/119107.mp3` | Toaster; popping up_1-2.aif | https://freesound.org/people/domrodrig/sounds/119107/ | domrodrig | CC0 1.0 | 2026-11-24 | toaster-pop a |
| `freesound/123253/123253.mp3` | MechanicalClamp.wav | https://freesound.org/people/Skullsmasha/sounds/123253/ | Skullsmasha | CC0 1.0 | 2026-11-24 | claw-drop f, claw-drop h |
| `freesound/135014/135014.mp3` | Box open | https://freesound.org/people/LeonsFlashlight/sounds/135014/ | LeonsFlashlight | CC0 1.0 | 2026-11-24 | gift-lid a |
| `freesound/151219/151219.mp3` | Solo Clap | https://freesound.org/people/OwlStorm/sounds/151219/ | OwlStorm | CC0 1.0 | 2026-11-24 | snail-cheer a, links-routed-hop-cup a |
| `freesound/155660/155660.mp3` | cig_extinguish.wav | https://freesound.org/people/the_semen_incident/sounds/155660/ | the_semen_incident | CC0 1.0 | 2026-11-24 | campfire-put-out a |
| `freesound/164557/164557.mp3` | Toaster pop 1.wav | https://freesound.org/people/deleted_user_2104797/sounds/164557/ | deleted_user_2104797 | CC0 1.0 | 2026-11-24 | toaster-pop a |
| `freesound/170583/170583.mp3` | Party horn.wav | https://freesound.org/people/audiosmedia/sounds/170583/ | audiosmedia | CC0 1.0 | 2026-11-24 | snail-cheer d |
| `freesound/178732/178732.mp3` | Rock In Water Splash-Plop 3.aif | https://freesound.org/people/jc144940/sounds/178732/ | jc144940 | CC0 1.0 | 2026-11-24 | reel-cast b, reel-cast c |
| `freesound/188485/188485.mp3` | flip page | https://freesound.org/people/ROFD/sounds/188485/ | ROFD | CC0 1.0 | 2026-11-24 | page-tear h, pagesm-net-page a |
| `freesound/193058/193058.mp3` | ratchet.wav | https://freesound.org/people/Nomadyag/sounds/193058/ | Nomadyag | CC0 1.0 | 2026-11-24 | claw-drop g, site-menu-how-gears a, pagesm-dive-ratchet a |
| `freesound/202014/202014.mp3` | shower curtain fast.wav | https://freesound.org/people/ryancacophony/sounds/202014/ | ryancacophony | CC0 1.0 | 2026-11-24 | curtain-quick-change b |
| `freesound/215382/215382.mp3` | pencilsnap.wav | https://freesound.org/people/Reitanna/sounds/215382/ | Reitanna | CC0 1.0 | 2026-11-24 | snap h |
| `freesound/240313/240313.mp3` | marble drop | https://freesound.org/people/D.S.G./sounds/240313/ | D.S.G. | CC0 1.0 | 2026-11-24 | gumball-drop a, gumball-drop d |
| `freesound/251464/251464.mp3` | twig snap classic.wav | https://freesound.org/people/martian/sounds/251464/ | martian | CC0 1.0 | 2026-11-24 | snap h |
| `freesound/272034/272034.mp3` | Shower Curtain Pull Plastic | https://freesound.org/people/aldenroth2/sounds/272034/ | aldenroth2 | CC0 1.0 | 2026-11-24 | curtain-quick-change a |
| `freesound/319231/319231.mp3` | Stick Snap 1.wav | https://freesound.org/people/worthahep88/sounds/319231/ | worthahep88 | CC0 1.0 | 2026-11-24 | snap h |
| `freesound/320144/320144.mp3` | Blanket Movement 6 | https://freesound.org/people/OwlStorm/sounds/320144/ | OwlStorm | CC0 1.0 | 2026-11-24 | whoosh-short h |
| `freesound/321490/321490.mp3` | Tiny Splash | https://freesound.org/people/dslrguide/sounds/321490/ | dslrguide | CC0 1.0 | 2026-11-24 | reel-cast b, reel-cast c, build-elements-wish-hands-frog a |
| `freesound/321906/321906.mp3` | Walkie Talkie - Roger Beep | https://freesound.org/people/bruce965/sounds/321906/ | bruce965 | CC0 1.0 | 2026-11-24 | walkie-reply c, walkie-send a |
| `freesound/323703/323703.mp3` | funny yay.wav | https://freesound.org/people/Reitanna/sounds/323703/ | Reitanna | CC0 1.0 | 2026-11-24 | snail-cheer b, router-api-routes-janken-cheer a |
| `freesound/332604/332604.mp3` | Single Finger Snap | https://freesound.org/people/vckhaze/sounds/332604/ | vckhaze | CC0 1.0 | 2026-11-24 | snap e, snap f, snap i |
| `freesound/342541/342541.mp3` | Fast Paper Rip | https://freesound.org/people/sgrowe/sounds/342541/ | sgrowe | CC0 1.0 | 2026-11-24 | page-tear e |
| `freesound/343098/343098.mp3` | tear paper.wav | https://freesound.org/people/edschaefer/sounds/343098/ | edschaefer | CC0 1.0 | 2026-11-24 | page-tear f |
| `freesound/345102/345102.mp3` | SHOWER CURTAIN SLIDING.wav | https://freesound.org/people/metrostock99/sounds/345102/ | metrostock99 | CC0 1.0 | 2026-11-24 | curtain-quick-change d |
| `freesound/362622/362622.mp3` | Stamp | https://freesound.org/people/kermite607/sounds/362622/ | kermite607 | CC0 1.0 | 2026-11-24 | stamp-done a, stamp-nak d, home-popup-stamp a, router-pages-files3-owl-stamp a, api-form-r6-6-stamp a |
| `freesound/362623/362623.mp3` | Stamp | https://freesound.org/people/kermite607/sounds/362623/ | kermite607 | CC0 1.0 | 2026-11-24 | stamp-done a, stamp-nak d, home-popup-stamp a, router-pages-files3-owl-stamp a, api-form-r6-6-stamp a |
| `freesound/362624/362624.mp3` | Stamp | https://freesound.org/people/kermite607/sounds/362624/ | kermite607 | CC0 1.0 | 2026-11-24 | stamp-done a, stamp-nak d, home-popup-stamp a, router-pages-files3-owl-stamp a, api-form-r6-6-stamp a |
| `freesound/364932/364932.mp3` | hit-tap-strike-cardboard-box-13-times.wav | https://freesound.org/people/newagesoup/sounds/364932/ | newagesoup | CC0 1.0 | 2026-11-24 | pinata-whack a, router-pages-files3-owl-thud a |
| `freesound/368680/368680.mp3` | Knocking On Screen, 01.wav | https://freesound.org/people/LilMati/sounds/368680/ | LilMati | CC0 1.0 | 2026-11-24 | plane-bonk b, site-menu-native-phone a |
| `freesound/368682/368682.mp3` | Knocking On Screen, 02.wav | https://freesound.org/people/LilMati/sounds/368682/ | LilMati | CC0 1.0 | 2026-11-24 | plane-bonk b, site-menu-native-phone a |
| `freesound/369195/369195.mp3` | Pulling down drapes | https://freesound.org/people/cribbler/sounds/369195/ | cribbler | CC0 1.0 | 2026-11-24 | curtain-rope b, curtain-rope c |
| `freesound/371348/371348.mp3` | D4_opening box.mp3 | https://freesound.org/people/Iamgiorgio/sounds/371348/ | Iamgiorgio | CC0 1.0 | 2026-11-24 | gift-lid d, concepts-events-gift-shut b |
| `freesound/380137/380137.mp3` | Typewriter - single key - type 2.wav | https://freesound.org/people/yottasounds/sounds/380137/ | yottasounds | CC0 1.0 | 2026-11-24 | jukebox-select b, how-it-works-state-graph-rocket-ticket a |
| `freesound/384701/384701.mp3` | Relay and loud click | https://freesound.org/people/bassmosphere/sounds/384701/ | bassmosphere | CC0 1.0 | 2026-11-24 | bumper e, bumper f |
| `freesound/393494/393494.mp3` | Slosh A.wav | https://freesound.org/people/samuelcable/sounds/393494/ | samuelcable | CC0 1.0 | 2026-11-24 | how-it-works-compiler-bend-water a |
| `freesound/393811/393811.mp3` | Swish Single 4 | https://freesound.org/people/deleted_user_6479820/sounds/393811/ | deleted_user_6479820 | CC0 1.0 | 2026-11-24 | whoosh-short f, build-components-children4-phone-slide a, pagesm-net-swing a |
| `freesound/393814/393814.mp3` | Swish Single 1 | https://freesound.org/people/deleted_user_6479820/sounds/393814/ | deleted_user_6479820 | CC0 1.0 | 2026-11-24 | whoosh-short f, build-components-children4-phone-slide a, pagesm-net-swing a |
| `freesound/394101/394101.mp3` | Single Swish 5 | https://freesound.org/people/deleted_user_6479820/sounds/394101/ | deleted_user_6479820 | CC0 1.0 | 2026-11-24 | whoosh-short f, build-components-children4-phone-slide a, pagesm-net-swing a |
| `freesound/397548/397548.mp3` | Page Turn 01 | https://freesound.org/people/LilMati/sounds/397548/ | LilMati | CC0 1.0 | 2026-11-24 | page-tear h |
| `freesound/414260/414260.mp3` | windingOldAlarmClock.wav | https://freesound.org/people/tenkism/sounds/414260/ | tenkism | CC0 1.0 | 2026-11-24 | windup-wind a |
| `freesound/427389/427389.mp3` | Glass Tap | https://freesound.org/people/zembacraftworks/sounds/427389/ | zembacraftworks | CC0 1.0 | 2026-11-24 |  |
| `freesound/429215/429215.mp3` | 14 - Polea.wav | https://freesound.org/people/MichaelGillighan/sounds/429215/ | MichaelGillighan | CC0 1.0 | 2026-11-24 | curtain-rope d, links-routed-hop-flag a |
| `freesound/437230/437230.mp3` | Ratchet close long.wav | https://freesound.org/people/jameswrowles/sounds/437230/ | jameswrowles | CC0 1.0 | 2026-11-24 | claw-drop g |
| `freesound/444430/444430.mp3` | Toaster Pop.wav | https://freesound.org/people/MTJohnson/sounds/444430/ | MTJohnson | CC0 1.0 | 2026-11-24 | toaster-pop a, toaster-pop b |
| `freesound/445966/445966.mp3` | Wind-up sound | https://freesound.org/people/Breviceps/sounds/445966/ | Breviceps | CC0 1.0 | 2026-11-24 | windup-wind c, build-components-toys-release c, build-components-toys-stop d |
| `freesound/448474/448474.mp3` | es-stamp.wav | https://freesound.org/people/eddies2000/sounds/448474/ | eddies2000 | CC0 1.0 | 2026-11-24 | stamp-done b, stamp-nak c |
| `freesound/449128/449128.mp3` | Fingers Snapping | https://freesound.org/people/HarpyHarpHarp/sounds/449128/ | HarpyHarpHarp | CC0 1.0 | 2026-11-24 | snap e, snap f, snap i |
| `freesound/450270/450270.mp3` | pinball-flipper hits.wav | https://freesound.org/people/schafferdavid/sounds/450270/ | schafferdavid | CC0 1.0 | 2026-11-24 | bumper g, build-elements-pinball-sling a |
| `freesound/451644/451644.mp3` | paper towel tear perforated.wav | https://freesound.org/people/toddcircle/sounds/451644/ | toddcircle | CC0 1.0 | 2026-11-24 | page-tear g, api-endpoint-r6-3-rip a, api-endpoint-r6-3-free a, pages-slice-4-tear a |
| `freesound/464143/464143.mp3` | toeshuffles.wav | https://freesound.org/people/TheRealAmandaStone/sounds/464143/ | TheRealAmandaStone | CC0 1.0 | 2026-11-24 | lineup-swap d |
| `freesound/464697/464697.mp3` | fishingreel_throw.wav | https://freesound.org/people/BranndyBottle/sounds/464697/ | BranndyBottle | CC0 1.0 | 2026-11-24 | reel-cast b |
| `freesound/468179/468179.mp3` | 27Madera_Al_Fuego.wav.wav | https://freesound.org/people/juliadang/sounds/468179/ | juliadang | CC0 1.0 | 2026-11-24 | campfire-add-log a |
| `freesound/470710/470710.mp3` | traditional stamp.wav | https://freesound.org/people/I.fekry/sounds/470710/ | I.fekry | CC0 1.0 | 2026-11-24 | stamp-nak a |
| `freesound/475879/475879.mp3` | ESE - WHOOSH - CALM - Fire Flame.wav | https://freesound.org/people/EpicSoundEffects/sounds/475879/ | EpicSoundEffects | CC0 1.0 | 2026-11-24 | campfire-add-log d, router-api-routes-janken-flare a, how-it-works-compiler-bend-fire a |
| `freesound/484968/484968.mp3` | Quiet Page Turn - 8 | https://freesound.org/people/SpaceJoe/sounds/484968/ | SpaceJoe | CC0 1.0 | 2026-11-24 | whoosh-short g, concepts-events-form-reload a |
| `freesound/497334/497334.mp3` | hot stone in the water.wav | https://freesound.org/people/16GPanskaSibinska_N/sounds/497334/ | 16GPanskaSibinska_N | CC0 1.0 | 2026-11-24 | campfire-put-out c |
| `freesound/502661/502661.mp3` | deal_five_cards.mp3 | https://freesound.org/people/eggdeng/sounds/502661/ | eggdeng | CC0 1.0 | 2026-11-24 | card-draw b |
| `freesound/509505/509505.mp3` | Lid Flip/ Pop - 7.wav | https://freesound.org/people/SpaceJoe/sounds/509505/ | SpaceJoe | CC0 1.0 | 2026-11-24 | gift-lid b, payload2-secret-sweets-lid a |
| `freesound/514486/514486.mp3` | Office stamp | https://freesound.org/people/whammy/sounds/514486/ | whammy | CC0 1.0 | 2026-11-24 | stamp-done c |
| `freesound/515643/515643.mp3` | ding2.wav | https://freesound.org/people/MashedTatoes2/sounds/515643/ | MashedTatoes2 | CC0 1.0 | 2026-11-24 | bumper f |
| `freesound/522164/522164.mp3` | Radio Buzz / Squelch 1 | https://freesound.org/people/magnuswaker/sounds/522164/ | magnuswaker | CC0 1.0 | 2026-11-24 | walkie-reply a, walkie-reply b, walkie-reply d, walkie-talk a, walkie-talk d |
| `freesound/524204/524204.mp3` | Radio Static | https://freesound.org/people/JovianSounds/sounds/524204/ | JovianSounds | CC0 1.0 | 2026-11-24 | walkie-reply a, walkie-reply b, walkie-reply c, walkie-send c, walkie-talk c, walkie-talk d, walkie-wait a, walkie-wait b, walkie-wait c, build-elements-label2-notes-static a |
| `freesound/524205/524205.mp3` | Radio Sign Off / Squelch | https://freesound.org/people/JovianSounds/sounds/524205/ | JovianSounds | CC0 1.0 | 2026-11-24 | walkie-reply a, walkie-reply b, walkie-reply d, walkie-send b |
| `freesound/529925/529925.mp3` | Whip Crack.m4a | https://freesound.org/people/SciFiSounds/sounds/529925/ | SciFiSounds | CC0 1.0 | 2026-11-24 | snap g |
| `freesound/530355/530355.mp3` | Fire.wav | https://freesound.org/people/danielpodlovics/sounds/530355/ | danielpodlovics | CC0 1.0 | 2026-11-24 | campfire-add-log c |
| `freesound/534701/534701.mp3` | Gumball Machine | https://freesound.org/people/plasterbrain/sounds/534701/ | plasterbrain | CC0 1.0 | 2026-11-24 | gumball-crank a, gumball-crank b, gumball-drop c, gumball-drop d |
| `freesound/554208/554208.mp3` | cardsound32562 | https://freesound.org/people/memes_hodachy/sounds/554208/ | memes_hodachy | CC0 1.0 | 2026-11-24 | card-discard a |
| `freesound/557125/557125.mp3` | MaleVoiceWoohoo.wav | https://freesound.org/people/melisandepope/sounds/557125/ | melisandepope | CC0 1.0 | 2026-11-24 | snail-cheer c, api2-skate-woo a |
| `freesound/568479/568479.mp3` | Mechanical Robotic Motor | https://freesound.org/people/ItsThatRoboGuy/sounds/568479/ | ItsThatRoboGuy | CC0 1.0 | 2026-11-24 | claw-drop e, claw-drop i, concepts-async-claw-aim a, concepts-async-claw-prize a |
| `freesound/571577/571577.mp3` | Playing Card Deal Variation 1 | https://freesound.org/people/el_boss/sounds/571577/ | el_boss | CC0 1.0 | 2026-11-24 | card-draw a |
| `freesound/594226/594226.mp3` | Tap tap tap | https://freesound.org/people/CaptainYulef/sounds/594226/ | CaptainYulef | CC0 1.0 | 2026-11-24 | error f, concepts-events-form-refuse a |
| `freesound/596484/596484.mp3` | Planks Dropped.wav | https://freesound.org/people/EugeneEverett/sounds/596484/ | EugeneEverett | CC0 1.0 | 2026-11-24 | shape-sorter-drop a, shape-sorter-drop b, shape-sorter-drop d, router-pages-files3-map-bridge a |
| `freesound/596517/596517.mp3` | Tapping on glass.wav | https://freesound.org/people/EugeneEverett/sounds/596517/ | EugeneEverett | CC0 1.0 | 2026-11-24 | plane-bonk d |
| `freesound/615298/615298.mp3` | Big heavy button press | https://freesound.org/people/bog.dan.0/sounds/615298/ | bog.dan.0 | CC0 1.0 | 2026-11-24 | jukebox-select a, jukebox-select c |
| `freesound/616492/616492.mp3` | clank.wav | https://freesound.org/people/Empiremonkey/sounds/616492/ | Empiremonkey | CC0 1.0 | 2026-11-24 | snap f, snap i |
| `freesound/623079/623079.mp3` | knock.wav | https://freesound.org/people/rundog/sounds/623079/ | rundog | CC0 1.0 | 2026-11-24 | error h |
| `freesound/637533/637533.mp3` | flame burst ignite bbq barbecue.flac | https://freesound.org/people/kyles/sounds/637533/ | kyles | CC0 1.0 | 2026-11-24 | campfire-add-log b, how-it-works-compiler-bend-fire a, router-data-cleaver-ember a |
| `freesound/646755/646755.mp3` | marble bounce 01.ogg | https://freesound.org/people/pbimal/sounds/646755/ | pbimal | CC0 1.0 | 2026-11-24 | gumball-drop a, gumball-drop b, gumball-drop d |
| `freesound/652735/652735.mp3` | Wind Up Drum Robot - Short.wav | https://freesound.org/people/alexanderdanner/sounds/652735/ | alexanderdanner | CC0 1.0 | 2026-11-24 | windup-walk d, build-components-toys-release b, build-components-toys-hop d |
| `freesound/653911/653911.mp3` | candle-extinguish.wav | https://freesound.org/people/Krokulator/sounds/653911/ | Krokulator | CC0 1.0 | 2026-11-24 | campfire-put-out d |
| `freesound/666290/666290.mp3` | Water steaming on hot surface #1 | https://freesound.org/people/Ekrcoaster/sounds/666290/ | Ekrcoaster | CC0 1.0 | 2026-11-24 | campfire-put-out b |
| `freesound/667272/667272.mp3` | Bottle Slosh | https://freesound.org/people/alegemaate/sounds/667272/ | alegemaate | CC0 1.0 | 2026-11-24 | how-it-works-compiler-bend-water a |
| `freesound/667273/667273.mp3` | Bottle Slosh 2 | https://freesound.org/people/alegemaate/sounds/667273/ | alegemaate | CC0 1.0 | 2026-11-24 |  |
| `freesound/674028/674028.mp3` | 230104-034_normalized_robot_relay_click.wav | https://freesound.org/people/mmmtoop/sounds/674028/ | mmmtoop | CC0 1.0 | 2026-11-24 | jukebox-select c |
| `freesound/679204/679204.mp3` | 12 Volt Solenoid Clicks | https://freesound.org/people/shdwtek/sounds/679204/ | shdwtek | CC0 1.0 | 2026-11-24 | bumper e, bumper f, tooling-testing-robot-tap a |
| `freesound/699314/699314.mp3` | Book_Misc_09 | https://freesound.org/people/Valenspire/sounds/699314/ | Valenspire | CC0 1.0 | 2026-11-24 | whoosh-short e, concepts-events-gift-tag b |
| `freesound/701314/701314.mp3` | Walkie Talkie button press tone | https://freesound.org/people/SEF7/sounds/701314/ | SEF7 | CC0 1.0 | 2026-11-24 | walkie-talk b |
| `freesound/701330/701330.mp3` | Walkie Talkie radio static | https://freesound.org/people/SEF7/sounds/701330/ | SEF7 | CC0 1.0 | 2026-11-24 | walkie-wait d |
| `freesound/709969/709969.mp3` | Toaster popping up | https://freesound.org/people/Squidems/sounds/709969/ | Squidems | CC0 1.0 | 2026-11-24 | toaster-pop c |
| `freesound/725663/725663.mp3` | tap on glass | https://freesound.org/people/bakejt/sounds/725663/ | bakejt | CC0 1.0 | 2026-11-24 | plane-bonk a |
| `freesound/734580/734580.mp3` | Single Medium-Length Wind-up | https://freesound.org/people/horraceradishh/sounds/734580/ | horraceradishh | CC0 1.0 | 2026-11-24 | windup-walk c, build-components-toys-release d, build-components-toys-stop b |
| `freesound/737233/737233.mp3` | Small Water Splash | https://freesound.org/people/qubodup/sounds/737233/ | qubodup | CC0 1.0 | 2026-11-24 | reel-cast b, reel-cast c, build-elements-wish-hands-frog a, links-routed-hop-splash a |
| `freesound/760245/760245.mp3` | Walkie-talkie end of transmission | https://freesound.org/people/LukaCafuka/sounds/760245/ | LukaCafuka | CC0 1.0 | 2026-11-24 | walkie-send b, walkie-send d |
| `freesound/785784/785784.mp3` | Clockwork_Vending_Machine_Dispenser | https://freesound.org/people/SoundsofTheMachine/sounds/785784/ | SoundsofTheMachine | CC0 1.0 | 2026-11-24 | gumball-crank c, router-api-routes-vending-motor b |
| `freesound/787405/787405.mp3` | Card Deal | https://freesound.org/people/RealSquink/sounds/787405/ | RealSquink | CC0 1.0 | 2026-11-24 | card-draw a |
| `freesound/789632/789632.mp3` | Pizzabox hit | https://freesound.org/people/Sadiquecat/sounds/789632/ | Sadiquecat | CC0 1.0 | 2026-11-24 | pinata-whack b, pinata-whack c |
| `freesound/802697/802697.mp3` | Rope - Quick snatch | https://freesound.org/people/Vrymaa/sounds/802697/ | Vrymaa | CC0 1.0 | 2026-11-24 | curtain-rope a, curtain-rope c |
| `freesound/809226/809226.mp3` | footsteps, shuffle, hardwood01 | https://freesound.org/people/Alpaca_Audio/sounds/809226/ | Alpaca_Audio | CC0 1.0 | 2026-11-24 | lineup-swap c |
| `freesound/814249/814249.mp3` | stamp_4presses_paper.wav / Old mechanical stamp, pressing four times, paper hits | https://freesound.org/people/Mihacappy/sounds/814249/ | Mihacappy | CC0 1.0 | 2026-11-24 | stamp-nak b |
| `freesound/816018/816018.mp3` | Footsteps w Clothes Loop | https://freesound.org/people/qubodup/sounds/816018/ | qubodup | CC0 1.0 | 2026-11-24 | lineup-swap b |
| `freesound/828802/828802.mp3` | Paper Page Flip | https://freesound.org/people/OnlyOz/sounds/828802/ | OnlyOz | CC0 1.0 | 2026-11-24 | card-discard d, home-popup-rise a |
| `freesound/844058/844058.mp3` | Stamp | https://freesound.org/people/TheArbuzikYT/sounds/844058/ | TheArbuzikYT | CC0 1.0 | 2026-11-24 | stamp-nak a |
| `freesound/853287/853287.mp3` | Casting Fishing Rod for Game Fishing SFX | https://freesound.org/people/el_boss/sounds/853287/ | el_boss | CC0 1.0 | 2026-11-24 | reel-cast a, reel-cast d |
| `freesound/866808/866808.mp3` | Test-Open Lid 4 | https://freesound.org/people/CAT-FOX_ALEX/sounds/866808/ | CAT-FOX_ALEX | CC0 1.0 | 2026-11-24 | gift-lid c |
| `freesound/173079/173079.mp3` | bold-pen-stroke.wav | https://freesound.org/people/deameon1427/sounds/173079/ | deameon1427 | CC0 1.0 | 2026-11-25 | lists-lineup-arrow c, home-intro-tick a, home-intro-strike a |
| `freesound/428338/428338.mp3` | Underlining Stroke on Paper | https://freesound.org/people/zembacraftworks/sounds/428338/ | zembacraftworks | CC0 1.0 | 2026-11-25 | lists-lineup-arrow a, home-intro-tick a, home-intro-tick b, site-menu-concepts-strike a |
| `freesound/632477/632477.mp3` | Pencil writing on paper (4 strokes) | https://freesound.org/people/ani_music/sounds/632477/ | ani_music | CC0 1.0 | 2026-11-25 | lists-lineup-arrow b, concepts-state-anatomy-strike a, start-reading-tsui-printout-mark b, tooling-testing-runner-pass a, home-popup-tie a |
| `freesound/536757/536757.mp3` | GaspM.ogg | https://freesound.org/people/egomassive/sounds/536757/ | egomassive | CC0 1.0 | 2026-11-25 | lists-lineup-gasp a |
| `freesound/344415/344415.mp3` | Male Gasp 4.wav | https://freesound.org/people/jawbutch/sounds/344415/ | jawbutch | CC0 1.0 | 2026-11-25 | lists-lineup-gasp b |
| `freesound/427430/427430.mp3` | andyGasp.wav | https://freesound.org/people/ecbhappyinc/sounds/427430/ | ecbhappyinc | CC0 1.0 | 2026-11-25 | lists-lineup-gasp c |
| `freesound/686364/686364.mp3` | Cartoony Gasp.wav | https://freesound.org/people/randewd/sounds/686364/ | randewd | CC0 1.0 | 2026-11-25 | lists-lineup-gasp d |
| `freesound/26349/26349.mp3` | partypopper.flac | https://freesound.org/people/Streety/sounds/26349/ | Streety | CC0 1.0 | 2026-11-25 | lists-race-finish a |
| `freesound/334224/334224.mp3` | blaster.wav | https://freesound.org/people/jradcoolness/sounds/334224/ | jradcoolness | CC0 1.0 | 2026-11-25 | styling-cantina-shot a, styling-cantina-shot c |
| `freesound/385810/385810.mp3` | Slinky "Pew!" Laser Sound | https://freesound.org/people/mickeymephistopheles/sounds/385810/ | mickeymephistopheles | CC0 1.0 | 2026-11-25 | styling-cantina-shot b |
| `freesound/722675/722675.mp3` | Fabric - Clothes Rustling - Ren | https://freesound.org/people/renrenrenrenren/sounds/722675/ | renrenrenrenren | CC0 1.0 | 2026-11-25 | styling-quick-change-rustle a |
| `freesound/566193/566193.mp3` | Clothes' Rustles - 3 Sounds in One! - Sound #2 | https://freesound.org/people/njjjjjjjjjjjjjjjjjjjjjjjj/sounds/566193/ | njjjjjjjjjjjjjjjjjjjjjjjj | CC0 1.0 | 2026-11-25 | styling-quick-change-rustle b |
| `freesound/429080/429080.mp3` | Shirt Clothing Movement | https://freesound.org/people/leonelmail/sounds/429080/ | leonelmail | CC0 1.0 | 2026-11-25 | styling-quick-change-rustle c |
| `freesound/855286/855286.mp3` | Swooshes, swish, small, variations, stick, woosh, swing, weapon | https://freesound.org/people/Oldome/sounds/855286/ | Oldome | CC0 1.0 | 2026-11-25 | build-elements-pinata-swing a |
| `freesound/352719/352719.mp3` | Woosh (stick swung in the air) | https://freesound.org/people/Dalesome/sounds/352719/ | Dalesome | CC0 1.0 | 2026-11-25 | build-elements-pinata-swing b |
| `freesound/855844/855844.mp3` | Whoosh - Long Bamboo stick - OS ST 13 | https://freesound.org/people/Sadiquecat/sounds/855844/ | Sadiquecat | CC0 1.0 | 2026-11-25 | build-elements-pinata-swing c |
| `freesound/625306/625306.mp3` | Paper-covered Cardboard Impacts | https://freesound.org/people/HECKFRICKER/sounds/625306/ | HECKFRICKER | CC0 1.0 | 2026-11-25 | build-elements-pinata-whack a, build-elements-pinata-burst a, build-elements-wish-counter-snap a, build-elements-wish-counter-cat a, build-elements-wish-packet-snap a, router-pages-files3-owl-drop a |
| `freesound/625305/625305.mp3` | Paper Impacts | https://freesound.org/people/HECKFRICKER/sounds/625305/ | HECKFRICKER | CC0 1.0 | 2026-11-25 | build-elements-pinata-whack b, home-name-stick a, shared-towers-hit a |
| `freesound/232564/232564.mp3` | PaperTeared.wav | https://freesound.org/people/ArnyDnD/sounds/232564/ | ArnyDnD | CC0 1.0 | 2026-11-25 | build-elements-pinata-burst a, build-elements-pinata-burst b |
| `freesound/574883/574883.mp3` | Dropping candy marbles stones crash scatter 06.mp3 | https://freesound.org/people/TRP/sounds/574883/ | TRP | CC0 1.0 | 2026-11-25 | build-elements-pinata-sweets a, links-routed-mine-break-rock a, how-it-works-compiler-bend-earth a |
| `freesound/450267/450267.mp3` | pinball-ball being launched by plunger.wav | https://freesound.org/people/schafferdavid/sounds/450267/ | schafferdavid | CC0 1.0 | 2026-11-25 | build-elements-pinball-pull a, build-elements-pinball-launch a |
| `freesound/384702/384702.mp3` | Instant Drain | https://freesound.org/people/bassmosphere/sounds/384702/ | bassmosphere | CC0 1.0 | 2026-11-25 | build-elements-pinball-launch b, build-elements-pinball-drain a |
| `freesound/450266/450266.mp3` | pinball-ball falling under flippers.wav | https://freesound.org/people/schafferdavid/sounds/450266/ | schafferdavid | CC0 1.0 | 2026-11-25 | build-elements-pinball-drain a |
| `freesound/450265/450265.mp3` | pinball-bumper hits.wav | https://freesound.org/people/schafferdavid/sounds/450265/ | schafferdavid | CC0 1.0 | 2026-11-25 | build-elements-pinball-bumper a |
| `freesound/172274/172274.mp3` | slickchick_reels.wav | https://freesound.org/people/relwin/sounds/172274/ | relwin | CC0 1.0 | 2026-11-25 | build-elements-pinball-score a |
| `freesound/450268/450268.mp3` | pinball-backbox scoring mechanism in action.wav | https://freesound.org/people/schafferdavid/sounds/450268/ | schafferdavid | CC0 1.0 | 2026-11-25 | build-elements-pinball-score b |
| `freesound/141254/141254.mp3` | Mexican Wave | https://freesound.org/people/OroborosNZ/sounds/141254/ | OroborosNZ | CC0 1.0 | 2026-11-25 | build-elements-wave-cheer a |
| `freesound/333421/333421.mp3` | Woo 2.wav | https://freesound.org/people/jayfrosting/sounds/333421/ | jayfrosting | CC0 1.0 | 2026-11-25 | build-elements-wave-cheer b, links-navigate-snl-win a |
| `freesound/443055/443055.mp3` | Wheels_Rolling_Wooden_Floor.WAV | https://freesound.org/people/AmberdeMeillon/sounds/443055/ | AmberdeMeillon | CC0 1.0 | 2026-11-25 | concepts-async-curtain-wagon a, concepts-async-curtain-set a |
| `freesound/446634/446634.mp3` | ThumbTack | https://freesound.org/people/Nicolas4677/sounds/446634/ | Nicolas4677 | CC0 1.0 | 2026-11-25 | concepts-async-planes-pin a, router-pages-district-pin a, payload2-secret-sweets-pin a, diagnostics-warn-lair-lift a, diagnostics-warn-lair-pin a, api-form-r6-6-pin a |
| `freesound/536476/536476.mp3` | Sleeping Dragon.wav | https://freesound.org/people/BaDoink/sounds/536476/ | BaDoink | CC0 1.0 | 2026-11-25 | concepts-async-corridor-dragon a |
| `freesound/565086/565086.mp3` | Sash Window Open and Close | https://freesound.org/people/jamesdrake89/sounds/565086/ | jamesdrake89 | CC0 1.0 | 2026-11-25 | concepts-async-planes-sash a, concepts-async-planes-pin a |
| `freesound/607911/607911.mp3` | Wooden Door Open and Close | https://freesound.org/people/IENBA/sounds/607911/ | IENBA | CC0 1.0 | 2026-11-25 | concepts-async-corridor-door a, start-reading-tsui-doorway-arrive a, start-reading-tsui-doorway-grandalf a |
| `freesound/770083/770083.mp3` | Footsteps Knight team - Walk & run, castle hall | https://freesound.org/people/Vrymaa/sounds/770083/ | Vrymaa | CC0 1.0 | 2026-11-25 | concepts-async-corridor-steps a |
| `freesound/825859/825859.mp3` | Hourglass - Sand flow light | https://freesound.org/people/Vrymaa/sounds/825859/ | Vrymaa | CC0 1.0 | 2026-11-25 | concepts-async-corridor-hourglass b |
| `freesound/467299/467299.mp3` | Elevator Ding.wav | https://freesound.org/people/XfiXy8/sounds/467299/ | XfiXy8 | CC0 1.0 | 2026-11-25 | concepts-events-lift-arrive a |
| `freesound/879807/879807.mp3` | Elevator Ding | https://freesound.org/people/Qvantor/sounds/879807/ | Qvantor | CC0 1.0 | 2026-11-25 | concepts-events-lift-arrive b |
| `freesound/588718/588718.mp3` | Elevator Ding | https://freesound.org/people/collierhs_colinlib/sounds/588718/ | collierhs_colinlib | CC0 1.0 | 2026-11-25 | concepts-events-lift-arrive c |
| `freesound/476800/476800.mp3` | elevator door and ding | https://freesound.org/people/jamie7001/sounds/476800/ | jamie7001 | CC0 1.0 | 2026-11-25 |  |
| `freesound/17972/17972.mp3` | safe.wav | https://freesound.org/people/cognito%20perceptu/sounds/17972/ | cognito perceptu | CC0 1.0 | 2026-11-25 | concepts-events-safe-dial a, concepts-events-safe-dial b, concepts-events-safe-open a, concepts-events-safe-open b, concepts-events-safe-shut b |
| `freesound/678254/678254.mp3` | Bank Vault Combination Lock Sound - V6 | https://freesound.org/people/Pixeliota/sounds/678254/ | Pixeliota | CC0 1.0 | 2026-11-25 | concepts-events-safe-dial c |
| `freesound/154936/154936.mp3` | Safe.mp3 | https://freesound.org/people/Dillin523/sounds/154936/ | Dillin523 | CC0 1.0 | 2026-11-25 |  |
| `freesound/362052/362052.mp3` | safe deposit box door open close squeak various lock unlock.flac | https://freesound.org/people/kyles/sounds/362052/ | kyles | CC0 1.0 | 2026-11-25 |  |
| `freesound/115528/115528.mp3` | Combination_Lock_Packer7497.wav | https://freesound.org/people/packer7497/sounds/115528/ | packer7497 | CC0 1.0 | 2026-11-25 |  |
| `freesound/869851/869851.mp3` | Rain_Hitting_Window_9 | https://freesound.org/people/SignatureSoundsOrg/sounds/869851/ | SignatureSoundsOrg | CC0 1.0 | 2026-11-25 | concepts-events-weather-rain a, build-elements-label2-chat-rain a, build-elements-mixer-rain a |
| `freesound/320473/320473.mp3` | Rain on the windows | https://freesound.org/people/davidbain/sounds/320473/ | davidbain | CC0 1.0 | 2026-11-25 | concepts-events-weather-rain b |
| `freesound/679176/679176.mp3` | rain_loop.wav | https://freesound.org/people/Krokulator/sounds/679176/ | Krokulator | CC0 1.0 | 2026-11-25 |  |
| `freesound/344887/344887.mp3` | Strong wind | https://freesound.org/people/lextrack/sounds/344887/ | lextrack | CC0 1.0 | 2026-11-25 | concepts-events-weather-wind a, how-it-works-compiler-bend-air a |
| `freesound/706532/706532.mp3` | Wind in the tree with squeaking branches | https://freesound.org/people/Garuda1982/sounds/706532/ | Garuda1982 | CC0 1.0 | 2026-11-25 | concepts-events-weather-wind b |
| `freesound/210220/210220.mp3` | Rolling Wind - looping | https://freesound.org/people/ERR0/sounds/210220/ | ERR0 | CC0 1.0 | 2026-11-25 |  |
| `freesound/521843/521843.mp3` | Outdoors_Night_CricketsLoop.wav | https://freesound.org/people/MrFossy/sounds/521843/ | MrFossy | CC0 1.0 | 2026-11-25 | concepts-events-weather-night a |
| `freesound/167304/167304.mp3` | Night_crickets_Loopable.wav | https://freesound.org/people/2887679652/sounds/167304/ | 2887679652 | CC0 1.0 | 2026-11-25 | concepts-events-weather-night b |
| `freesound/403507/403507.mp3` | Rubber-Duck_Squeezes.wav | https://freesound.org/people/LamaMakesMusic/sounds/403507/ | LamaMakesMusic | CC0 1.0 | 2026-11-25 |  |
| `freesound/201285/201285.mp3` | Rubber duck toy squeaking.wav | https://freesound.org/people/panmaterac/sounds/201285/ | panmaterac | CC0 1.0 | 2026-11-25 | concepts-events-gift-duck b, pages-files-r6-3-squeak a |
| `freesound/350917/350917.mp3` | rubber duck -CsG-.wav | https://freesound.org/people/csaszi/sounds/350917/ | csaszi | CC0 1.0 | 2026-11-25 | concepts-events-gift-duck a |
| `freesound/527528/527528.mp3` | Frog Ribbit | https://freesound.org/people/Jerimee/sounds/527528/ | Jerimee | CC0 1.0 | 2026-11-25 | concepts-events-well-croak a |
| `freesound/536759/536759.mp3` | Frog.ogg | https://freesound.org/people/egomassive/sounds/536759/ | egomassive | CC0 1.0 | 2026-11-25 | concepts-events-well-croak b, shared-towers-pond-croak a |
| `freesound/188195/188195.mp3` | Green frog, croaking.wav | https://freesound.org/people/SpliceSound/sounds/188195/ | SpliceSound | CC0 1.0 | 2026-11-25 |  |
| `freesound/495914/495914.mp3` | FOLEY_Small box lid closing_1.wav | https://freesound.org/people/WilliamJMeyer/sounds/495914/ | WilliamJMeyer | CC0 1.0 | 2026-11-25 | concepts-events-gift-shut a |
| `freesound/489725/489725.mp3` | toaster_down 01.wav | https://freesound.org/people/ShadowSilhouette/sounds/489725/ | ShadowSilhouette | CC0 1.0 | 2026-11-25 | concepts-events-toaster-lever a |
| `freesound/272232/272232.mp3` | toaster lever | https://freesound.org/people/spanrucker/sounds/272232/ | spanrucker | CC0 1.0 | 2026-11-25 |  |
| `freesound/708193/708193.mp3` | Pouring Beads into Glass Bowl | https://freesound.org/people/RileyB711/sounds/708193/ | RileyB711 | CC0 1.0 | 2026-11-25 | concepts-state-gauntlet-dust a |
| `freesound/467301/467301.mp3` | Sand slidding out of shovel slowly.wav | https://freesound.org/people/XfiXy8/sounds/467301/ | XfiXy8 | CC0 1.0 | 2026-11-25 | concepts-state-gauntlet-dust b, links-routed-mine-break-dirt a |
| `freesound/448334/448334.mp3` | marbles - 15cm ceramic bowl - drop - handful of ~13mm marbles 05.wav | https://freesound.org/people/Anthousai/sounds/448334/ | Anthousai | CC0 1.0 | 2026-11-25 | concepts-state-gauntlet-refill a |
| `freesound/573197/573197.mp3` | candy_bar_drop.wav | https://freesound.org/people/j1987/sounds/573197/ | j1987 | CC0 1.0 | 2026-11-25 | concepts-state-vending-drop a |
| `freesound/553527/553527.mp3` | Soda_Can_Drop_in_Plastic_Bin | https://freesound.org/people/WavJunction.com/sounds/553527/ | WavJunction.com | CC0 1.0 | 2026-11-25 | concepts-state-vending-can a |
| `freesound/365503/365503.mp3` | Letterbox with post.mp3 | https://freesound.org/people/Caitlin_100/sounds/365503/ | Caitlin_100 | CC0 1.0 | 2026-11-25 | concepts-state-vending-flap-full a |
| `freesound/635649/635649.mp3` | reel to reel tape machine flap open close metal plastic click.flac | https://freesound.org/people/kyles/sounds/635649/ | kyles | CC0 1.0 | 2026-11-25 | concepts-state-vending-flap-empty a |
| `freesound/507091/507091.mp3` | Fish Jumping Splash 2.wav | https://freesound.org/people/paulprit/sounds/507091/ | paulprit | CC0 1.0 | 2026-11-25 | concepts-state-fishing-bite a, how-it-works-goose-splash a |
| `freesound/507092/507092.mp3` | Fish Jumping Splash 1.wav | https://freesound.org/people/paulprit/sounds/507092/ | paulprit | CC0 1.0 | 2026-11-25 | concepts-state-fishing-bite a |
| `freesound/507094/507094.mp3` | Fish Splashing Release 1.wav | https://freesound.org/people/paulprit/sounds/507094/ | paulprit | CC0 1.0 | 2026-11-25 | concepts-state-fishing-bite a |
| `freesound/506162/506162.mp3` | Coffee Bag.wav | https://freesound.org/people/sifujordan/sounds/506162/ | sifujordan | CC0 1.0 | 2026-11-25 | concepts-state-beanshop-bag a |
| `freesound/679118/679118.mp3` | glasses on.wav | https://freesound.org/people/JHazen/sounds/679118/ | JHazen | CC0 1.0 | 2026-11-25 | concepts-state-object-disguise-on a |
| `freesound/817568/817568.mp3` | scrabblePieceOnWood | https://freesound.org/people/SilverDubloons/sounds/817568/ | SilverDubloons | CC0 1.0 | 2026-11-25 | concepts-state-tiles-set a, concepts-state-tiles-land a, concepts-state-tiles-bag a |
| `freesound/555042/555042.mp3` | Soccer Ball Kick | https://freesound.org/people/bittermelonheart/sounds/555042/ | bittermelonheart | CC0 1.0 | 2026-11-25 | concepts-state-keeper-kick a |
| `freesound/446639/446639.mp3` | Ball Kick | https://freesound.org/people/Nicolas4677/sounds/446639/ | Nicolas4677 | CC0 1.0 | 2026-11-25 | concepts-state-keeper-kick a |
| `freesound/261267/261267.mp3` | Soccer Kick.wav | https://freesound.org/people/musita182/sounds/261267/ | musita182 | CC0 1.0 | 2026-11-25 | concepts-state-keeper-kick a |
| `freesound/164536/164536.mp3` | Glove Catch 12 FF003.aif | https://freesound.org/people/martinimeniscus/sounds/164536/ | martinimeniscus | CC0 1.0 | 2026-11-25 | concepts-state-keeper-catch a |
| `freesound/514989/514989.mp3` | BallCatch.wav | https://freesound.org/people/ToastHatter/sounds/514989/ | ToastHatter | CC0 1.0 | 2026-11-25 | concepts-state-keeper-catch a |
| `freesound/683424/683424.mp3` | Pencil_Draw_Line_1.wav | https://freesound.org/people/SholeColtis/sounds/683424/ | SholeColtis | CC0 1.0 | 2026-11-25 | concepts-state-anatomy-strike a, start-reading-tsui-printout-mark a, home-popup-tie a |
| `freesound/82027/82027.mp3` | Body Fall Over.wav | https://freesound.org/people/raubana/sounds/82027/ | raubana | CC0 1.0 | 2026-11-25 | concepts-conditionals-battle-faint a, router-api-routes-janken-kneel a |
| `freesound/136542/136542.mp3` | ELECTRIC_ZAP_001.wav | https://freesound.org/people/JoelAudio/sounds/136542/ | JoelAudio | CC0 1.0 | 2026-11-25 | concepts-conditionals-boss-bolt a, router-data-cleaver-storm a |
| `freesound/171246/171246.mp3` | MetalClank2 | https://freesound.org/people/Oddworld/sounds/171246/ | Oddworld | CC0 1.0 | 2026-11-25 | concepts-computed-catscale-takeoff a |
| `freesound/214336/214336.mp3` | Breaking a Vase (remix) | https://freesound.org/people/zerolagtime/sounds/214336/ | zerolagtime | CC0 1.0 | 2026-11-25 | concepts-conditionals-room-pot b |
| `freesound/244425/244425.mp3` | creaking-door-open01.flac | https://freesound.org/people/Aiyumi/sounds/244425/ | Aiyumi | CC0 1.0 | 2026-11-25 | concepts-conditionals-room-door-open a, router-links-door-open a, build-shared-bones-wardrobe a |
| `freesound/320520/320520.mp3` | Rain (Field Recording) | https://freesound.org/people/Opticreep/sounds/320520/ | Opticreep | CC0 1.0 | 2026-11-25 | concepts-conditionals-battle-rain a |
| `freesound/336011/336011.mp3` | Sharp Explosion 4 (of 5) | https://freesound.org/people/Rudmer_Rotteveel/sounds/336011/ | Rudmer_Rotteveel | CC0 1.0 | 2026-11-25 | concepts-conditionals-boss-boom a |
| `freesound/344411/344411.mp3` | Spray Bottle Spritz.wav | https://freesound.org/people/jawbutch/sounds/344411/ | jawbutch | CC0 1.0 | 2026-11-25 | concepts-conditionals-battle-dew a |
| `freesound/555112/555112.mp3` | Spray Paint | https://freesound.org/people/wolfdoctor/sounds/555112/ | wolfdoctor | CC0 1.0 | 2026-12-05 | how-it-works-sneaker-spray a |
| `freesound/805297/805297.mp3` | goose honk | https://freesound.org/people/jahjahjahjah/sounds/805297/ | jahjahjahjah | CC0 1.0 | 2026-12-05 | how-it-works-goose-honk a |
| `freesound/583142/583142.mp3` | Puppy Bark | https://freesound.org/people/AntumDeluge/sounds/583142/ | AntumDeluge | CC0 1.0 | 2026-12-05 | how-it-works-puppy-bark a |
| `freesound/817395/817395.mp3` | Dog Chewing | https://freesound.org/people/SecureSubset/sounds/817395/ | SecureSubset | CC0 1.0 | 2026-12-05 | how-it-works-puppy-chew a |
| `freesound/185779/185779.mp3` | Unrolling a toilet paper roll | https://freesound.org/people/txirimiri/sounds/185779/ | txirimiri | CC0 1.0 | 2026-12-05 | how-it-works-puppy-unroll a, pages-slice-4-print a |
| `freesound/831458/831458.mp3` | Plushy Plop | https://freesound.org/people/Artistic_Dragonborn/sounds/831458/ | Artistic_Dragonborn | CC0 1.0 | 2026-12-05 | how-it-works-puppy-plop a |
| `freesound/362506/362506.mp3` | clonk1.aiff | https://freesound.org/people/Jetrod/sounds/362506/ | Jetrod | CC0 1.0 | 2026-11-25 | concepts-computed-catscale-weight a |
| `freesound/394185/394185.mp3` | Arrow  Loose.wav | https://freesound.org/people/saturdaysoundguy/sounds/394185/ | saturdaysoundguy | CC0 1.0 | 2026-11-25 | concepts-conditionals-boss-arrow a |
| `freesound/398448/398448.mp3` | Match Ignite (No Strike) | https://freesound.org/people/brachern/sounds/398448/ | brachern | CC0 1.0 | 2026-11-25 | concepts-computed-campfire-ignite a |
| `freesound/411148/411148.mp3` | running in grass | https://freesound.org/people/EvanSki/sounds/411148/ | EvanSki | CC0 1.0 | 2026-11-25 | concepts-conditionals-boss-flee a |
| `freesound/412595/412595.mp3` | Fast swipe.wav | https://freesound.org/people/ParadoxTheSock/sounds/412595/ | ParadoxTheSock | CC0 1.0 | 2026-11-25 | concepts-conditionals-battle-pounce a |
| `freesound/431174/431174.mp3` | Fireball Explosion.wav | https://freesound.org/people/Blankened/sounds/431174/ | Blankened | CC0 1.0 | 2026-11-25 | concepts-conditionals-battle-fire-hit a |
| `freesound/435711/435711.mp3` | orecart_move_1.wav | https://freesound.org/people/Amusquiz99/sounds/435711/ | Amusquiz99 | CC0 1.0 | 2026-11-25 | concepts-conditionals-mine-cart a |
| `freesound/442872/442872.mp3` | Fire Magic | https://freesound.org/people/qubodup/sounds/442872/ | qubodup | CC0 1.0 | 2026-11-25 | concepts-conditionals-battle-fireball a |
| `freesound/446624/446624.mp3` | explosion2.wav | https://freesound.org/people/IdkMrGarcia/sounds/446624/ | IdkMrGarcia | CC0 1.0 | 2026-11-25 | concepts-conditionals-boss-boom b |
| `freesound/464302/464302.mp3` | PaperSlide.wav | https://freesound.org/people/eyesonlegs/sounds/464302/ | eyesonlegs | CC0 1.0 | 2026-11-25 | start-reading-tsui-stencil-sheet b, home-popup-slide a, site-menu-migrate-page a, start-new-app-create-peek a, diagnostics-warn-lair-lift a |
| `freesound/495453/495453.mp3` | Magic Spell 05.wav | https://freesound.org/people/LilMati/sounds/495453/ | LilMati | CC0 1.0 | 2026-11-25 | concepts-conditionals-boss-magic a, start-reading-tsui-rsvp-sparkle b |
| `freesound/506665/506665.mp3` | Wood Creak Single V10 | https://freesound.org/people/Rudmer_Rotteveel/sounds/506665/ | Rudmer_Rotteveel | CC0 1.0 | 2026-11-25 | concepts-computed-level-creak a, router-pages-files3-map-bridge a |
| `freesound/521552/521552.mp3` | Arrow Impact | https://freesound.org/people/omerbhatti34/sounds/521552/ | omerbhatti34 | CC0 1.0 | 2026-11-25 | concepts-conditionals-boss-arrow a |
| `freesound/531031/531031.mp3` | bell8.wav | https://freesound.org/people/creeeeak/sounds/531031/ | creeeeak | CC0 1.0 | 2026-11-25 | concepts-computed-striker-bell a |
| `freesound/572645/572645.mp3` | Wood Floor Creak | https://freesound.org/people/sthran/sounds/572645/ | sthran | CC0 1.0 | 2026-11-25 | concepts-computed-level-creak b |
| `freesound/615761/615761.mp3` | whip and crack sound | https://freesound.org/people/JayRom01/sounds/615761/ | JayRom01 | CC0 1.0 | 2026-11-25 | concepts-conditionals-battle-thorns a |
| `freesound/648387/648387.mp3` | SlidePaperOnPaper.mp3 | https://freesound.org/people/Korczu/sounds/648387/ | Korczu | CC0 1.0 | 2026-11-25 | start-reading-tsui-stencil-sheet a, pages-files-r6-4-slide a, pages-slice-4-give a |
| `freesound/696746/696746.mp3` | lever.wav | https://freesound.org/people/Krokulator/sounds/696746/ | Krokulator | CC0 1.0 | 2026-11-25 | concepts-conditionals-mine-lever b |
| `freesound/714257/714257.mp3` | Puff of Smoke | https://freesound.org/people/qubodup/sounds/714257/ | qubodup | CC0 1.0 | 2026-11-25 | concepts-conditionals-boss-magic a, concepts-conditionals-boss-magic c |
| `freesound/723568/723568.mp3` | wood drop | https://freesound.org/people/CosmoX45/sounds/723568/ | CosmoX45 | CC0 1.0 | 2026-11-25 | concepts-computed-level-knock a |
| `freesound/787500/787500.mp3` | Lighter Ignite/Release | https://freesound.org/people/RealSquink/sounds/787500/ | RealSquink | CC0 1.0 | 2026-11-25 | concepts-computed-campfire-ignite b |
| `freesound/810043/810043.mp3` | Breaking pot short | https://freesound.org/people/anna_bliss/sounds/810043/ | anna_bliss | CC0 1.0 | 2026-11-25 | concepts-conditionals-room-pot a |
| `freesound/828131/828131.mp3` | lever.wav | https://freesound.org/people/Mihacappy/sounds/828131/ | Mihacappy | CC0 1.0 | 2026-11-25 | concepts-conditionals-mine-lever a |
| `freesound/840716/840716.mp3` | Sword Swing 1 | https://freesound.org/people/Nomagician/sounds/840716/ | Nomagician | CC0 1.0 | 2026-11-25 | concepts-conditionals-boss-sword a |
| `freesound/853286/853286.mp3` | Tesla Tower Zap - Electric Zap Short - Game SFX | https://freesound.org/people/el_boss/sounds/853286/ | el_boss | CC0 1.0 | 2026-11-25 | concepts-conditionals-boss-bolt b |
| `freesound/873140/873140.mp3` | Light Wood Door Close | https://freesound.org/people/loganzsound/sounds/873140/ | loganzsound | CC0 1.0 | 2026-11-25 | concepts-conditionals-room-door-close a, router-links-door-shut a |
| `freesound/878599/878599.mp3` | Power Up Charge | https://freesound.org/people/Qvantor/sounds/878599/ | Qvantor | CC0 1.0 | 2026-11-25 | concepts-conditionals-boss-charge a |
| `freesound/733927/733927.mp3` | Chess Pieces Move (Close) | https://freesound.org/people/JJTaynos/sounds/733927/ | JJTaynos | CC0 1.0 | 2026-11-25 | how-it-works-resuming-chess-place a, c, contributing-improve-the-docs-compare-knight a |
| `freesound/765866/765866.mp3` | Chess Pieces | https://freesound.org/people/MattyCauldron/sounds/765866/ | MattyCauldron | CC0 1.0 | 2026-11-25 | how-it-works-resuming-chess-place b, how-it-works-resuming-chess-lift a |
| `freesound/629182/629182.mp3` | Chess_foley_1.mp3 | https://freesound.org/people/Amatsuuu/sounds/629182/ | Amatsuuu | CC0 1.0 | 2026-11-25 | how-it-works-resuming-chess-capture a |
| `freesound/743298/743298.mp3` | Aggressive Imp Snarl | https://freesound.org/people/ChuckChuckGoof/sounds/743298/ | ChuckChuckGoof | CC0 1.0 | 2026-11-25 | how-it-works-lazy-chunks-riddle-snarl a |
| `freesound/269111/269111.mp3` | Hissing | https://freesound.org/people/VisualPony/sounds/269111/ | VisualPony | CC0 1.0 | 2026-11-25 | how-it-works-lazy-chunks-riddle-snarl b |
| `freesound/153419/153419.mp3` | vending machine motor.wav | https://freesound.org/people/Kyodon/sounds/153419/ | Kyodon | CC0 1.0 | 2026-11-25 | router-api-routes-vending-motor a |
| `freesound/844360/844360.mp3` | Payment Card drops on table | https://freesound.org/people/shogah/sounds/844360/ | shogah | CC0 1.0 | 2026-11-25 | router-api-routes-vending-card a |
| `freesound/752452/752452.mp3` | Light Clunk | https://freesound.org/people/KeenanAXQuinn/sounds/752452/ | KeenanAXQuinn | CC0 1.0 | 2026-11-25 | router-api-routes-vending-card c |
| `freesound/384700/384700.mp3` | Quarter Inserted, falls into coin return | https://freesound.org/people/bassmosphere/sounds/384700/ | bassmosphere | CC0 1.0 | 2026-11-25 | router-api-routes-vending-return a |
| `freesound/119558/119558.mp3` | Office_vending machine_coin return.aif | https://freesound.org/people/vrodge/sounds/119558/ | vrodge | CC0 1.0 | 2026-11-25 | router-api-routes-vending-return b |
| `freesound/232559/232559.mp3` | Coin Return Floor Coffee Machine.wav | https://freesound.org/people/sandufi/sounds/232559/ | sandufi | CC0 1.0 | 2026-11-25 | router-api-routes-vending-return c |
| `freesound/391704/391704.mp3` | jp_tinypadlock01.flac | https://freesound.org/people/JPolito/sounds/391704/ | JPolito | CC0 1.0 | 2026-11-25 | router-deploying-build-lock a |
| `freesound/164670/164670.mp3` | Lock rattle 5.wav | https://freesound.org/people/deleted_user_2104797/sounds/164670/ | deleted_user_2104797 | CC0 1.0 | 2026-11-25 | router-deploying-build-lock b, concepts-events-safe-rattle a |
| `freesound/347153/347153.mp3` | key unlocking door.wav | https://freesound.org/people/Mediaman57/sounds/347153/ | Mediaman57 | CC0 1.0 | 2026-11-25 | router-links-key-turn a, build-shared-bones-wardrobe a |
| `freesound/632483/632483.mp3` | Inserting a key into a steel padlock (Take A) | https://freesound.org/people/ani_music/sounds/632483/ | ani_music | CC0 1.0 | 2026-11-25 | router-links-key-turn b, router-links-key-balk b |
| `freesound/787499/787499.mp3` | Key in a lock | https://freesound.org/people/RealSquink/sounds/787499/ | RealSquink | CC0 1.0 | 2026-11-25 | router-links-key-turn b |
| `freesound/202099/202099.mp3` | Jiggle Key.wav | https://freesound.org/people/spookymodem/sounds/202099/ | spookymodem | CC0 1.0 | 2026-11-25 | router-links-key-balk a |
| `freesound/547024/547024.mp3` | Door_handle_opening_creak.wav | https://freesound.org/people/bouncyballblue/sounds/547024/ | bouncyballblue | CC0 1.0 | 2026-11-25 | router-links-door-open b, start-reading-tsui-doorway-arrive b |
| `freesound/461809/461809.mp3` | 1_Highlighter.wav | https://freesound.org/people/15GPanskaZacekSamuel/sounds/461809/ | 15GPanskaZacekSamuel | CC0 1.0 | 2026-11-25 | start-migrate-report-live a, home-intro-wash a, home-popup-wash a |
| `freesound/577935/577935.mp3` | Writing Checkmarks with Different Tools | https://freesound.org/people/AO-SoundPawz/sounds/577935/ | AO-SoundPawz | CC0 1.0 | 2026-11-25 | start-migrate-report-tick a, start-try-tick a, build-elements-todo-tick a, api-form-r6-2-tick a |
| `freesound/755450/755450.mp3` | Marker pen scratchy zipping writing sounds on textured paper sheet set | https://freesound.org/people/rmacalandag/sounds/755450/ | rmacalandag | CC0 1.0 | 2026-11-25 | start-migrate-report-cross a |
| `freesound/511699/511699.mp3` | document folder open-close #2.wav | https://freesound.org/people/Timbre/sounds/511699/ | Timbre | CC0 1.0 | 2026-11-25 | start-new-app-create-folder a, build-storage-notebook-open a, build-storage-notebook-close a |
| `freesound/566189/566189.mp3` | Pickup_Note_01.wav | https://freesound.org/people/scholzi982/sounds/566189/ | scholzi982 | CC0 1.0 | 2026-11-25 | how-it-works-the-big-idea-file-flap a, start-new-app-create-peek a, router-pages-files3-owl-grab a |
| `freesound/397847/397847.mp3` | Leather Sofa, Sit Down, Stand Up | https://freesound.org/people/Kinoton/sounds/397847/ | Kinoton | CC0 1.0 | 2026-11-25 | how-it-works-the-big-idea-cabin-sit a |
| `freesound/770112/770112.mp3` | Plants or ferns - Manipulation & Hit | https://freesound.org/people/Vrymaa/sounds/770112/ | Vrymaa | CC0 1.0 | 2026-11-25 | start-new-app-sprout-grow a |
| `freesound/404436/404436.mp3` | Bottle_Rocket_1.wav | https://freesound.org/people/Duesenbert/sounds/404436/ | Duesenbert | CC0 1.0 | 2026-11-25 | how-it-works-state-graph-rocket-launch a, build-components-fireworks-launch b |
| `freesound/695731/695731.mp3` | Bottle Rocket Launch #2.wav | https://freesound.org/people/Bryce835/sounds/695731/ | Bryce835 | CC0 1.0 | 2026-11-25 | how-it-works-state-graph-rocket-launch b |
| `freesound/383861/383861.mp3` | Pencil Eraser Erasing | https://freesound.org/people/deleted_user_7146007/sounds/383861/ | deleted_user_7146007 | CC0 1.0 | 2026-11-25 | home-name-rub a, build-elements-todo-rub a |
| `freesound/383856/383856.mp3` | Painters Tape Peeling | https://freesound.org/people/deleted_user_7146007/sounds/383856/ | deleted_user_7146007 | CC0 1.0 | 2026-11-25 | home-name-peel a, pages-files-r6-4-peel a |
| `freesound/367683/367683.mp3` | Paper Fold.MP3 | https://freesound.org/people/FunWithSound/sounds/367683/ | FunWithSound | CC0 1.0 | 2026-11-25 | home-popup-fold a, site-menu-router-pin a |
| `freesound/676730/676730.mp3` | Wooden Impacts.aiff | https://freesound.org/people/obbus/sounds/676730/ | obbus | CC0 1.0 | 2026-11-25 | concepts-computed-level-creak c, concepts-computed-level-creak f, concepts-computed-level-knock c |
| `freesound/482636/482636.mp3` | Wood Scrape 1_3 | https://freesound.org/people/Joao_Janz/sounds/482636/ | Joao_Janz | CC0 1.0 | 2026-11-25 | concepts-computed-level-creak d, idea2-tower-pull a, pages-catchall-r6-6-lift a |
| `freesound/857862/857862.mp3` | wood plank impact ground hits forest bouncing | https://freesound.org/people/unfa/sounds/857862/ | unfa | CC0 1.0 | 2026-11-25 | concepts-computed-level-creak d, concepts-computed-level-knock c |
| `freesound/481106/481106.mp3` | R28-55-Thumps on Large Hollow Wooden Surface.wav | https://freesound.org/people/craigsmith/sounds/481106/ | craigsmith | CC0 1.0 | 2026-11-25 | concepts-computed-level-creak e, start-reading-tsui-doorway-grandalf a |
| `freesound/797803/797803.mp3` | beads in glass bottle | https://freesound.org/people/blueshrimp1235/sounds/797803/ | blueshrimp1235 | CC0 1.0 | 2026-11-25 | snow-globe-shake e, snow-globe-shake h |
| `freesound/502525/502525.mp3` | Small rattling sounds - Christmas ornaments | https://freesound.org/people/RavenWolfProds/sounds/502525/ | RavenWolfProds | CC0 1.0 | 2026-11-25 | snow-globe-shake f |
| `freesound/874643/874643.mp3` | Chime Ball Pendant Sparkle Shakes Long 02 | https://freesound.org/people/loganzsound/sounds/874643/ | loganzsound | CC0 1.0 | 2026-11-25 | snow-globe-shake g, snow-globe-shake h, start-reading-tsui-rsvp-sparkle a |
| `freesound/806465/806465.mp3` | Woodlands Europe Spring Birdsong | https://freesound.org/people/rosshutton/sounds/806465/ | rosshutton | CC0 1.0 | 2026-11-25 | concepts-state-player-bed a, concepts-state-player-bed d |
| `freesound/567730/567730.mp3` | 200620 Brook, Stream, flowing water, close, gentle, Mineral Springs Rd, Hamilton, 3pm.flac | https://freesound.org/people/TRP/sounds/567730/ | TRP | CC0 1.0 | 2026-11-25 | concepts-state-player-bed b |
| `freesound/434822/434822.mp3` | Vinyl Crackle (Real).mp3 | https://freesound.org/people/beautifuldaymonster1968/sounds/434822/ | beautifuldaymonster1968 | CC0 1.0 | 2026-11-25 | concepts-state-player-bed c, concepts-state-player-bed d, concepts-state-player-scrub a, build-elements-mixer-vinyl a |
| `freesound/637931/637931.mp3` | vinyl record crackle nice stereo.flac | https://freesound.org/people/kyles/sounds/637931/ | kyles | CC0 1.0 | 2026-11-25 |  |
| `freesound/556722/556722.mp3` | Record Player Needle is dropped & Vinyl crackling | https://freesound.org/people/Breviceps/sounds/556722/ | Breviceps | CC0 1.0 | 2026-11-25 | concepts-state-player-needle a |
| `freesound/700527/700527.mp3` | Rewind Short.wav | https://freesound.org/people/LuKaiX/sounds/700527/ | LuKaiX | CC0 1.0 | 2026-11-25 | concepts-state-player-scrub b |
| `freesound/829499/829499.mp3` | UIMvmt_Equip Item, Weapon or Armor, Metallic Selection x4 | https://freesound.org/people/harrisonlace/sounds/829499/ | harrisonlace | CC0 1.0 | 2026-11-25 | concepts-state-gauntlet-snap a, concepts-state-gauntlet-snap b |
| `freesound/326868/326868.mp3` | Sword_Clash (7).wav | https://freesound.org/people/JohnBuhr/sounds/326868/ | JohnBuhr | CC0 1.0 | 2026-11-25 |  |
| `freesound/734264/734264.mp3` | TinyMetalThings2 | https://freesound.org/people/NoisyRedFox/sounds/734264/ | NoisyRedFox | CC0 1.0 | 2026-11-25 | concepts-state-gauntlet-snap d |
| `freesound/81405/81405.mp3` | Pencil on Table.wav | https://freesound.org/people/bsumusictech/sounds/81405/ | bsumusictech | CC0 1.0 | 2026-11-25 | site-menu-contributing-pencil a |
| `freesound/418331/418331.mp3` | clipboard slaps | https://freesound.org/people/cambrianman/sounds/418331/ | cambrianman | CC0 1.0 | 2026-11-25 | site-menu-apps-clipboard a |
| `freesound/542571/542571.mp3` | putting to go coffee cup down.wav | https://freesound.org/people/sidequesting/sounds/542571/ | sidequesting | CC0 1.0 | 2026-11-25 | home-intro-tap a, home-intro-tap c, home-ticket-ready b, home-ticket-ready c |
| `freesound/831438/831438.mp3` | Papercup lid | https://freesound.org/people/Sheyvan/sounds/831438/ | Sheyvan | CC0 1.0 | 2026-11-25 | home-intro-tap b, home-intro-tap c, home-ticket-ready b |
| `freesound/879808/879808.mp3` | Service Bell Ding | https://freesound.org/people/Qvantor/sounds/879808/ | Qvantor | CC0 1.0 | 2026-11-25 | home-ticket-ready a |
| `freesound/842664/842664.mp3` | Call Bell | https://freesound.org/people/megacharlie/sounds/842664/ | megacharlie | CC0 1.0 | 2026-11-25 | home-ticket-ready a |
| `freesound/824466/824466.mp3` | Coffee Machine, cup rinse, boiler hum, steam wand purge | https://freesound.org/people/PROpolisher/sounds/824466/ | PROpolisher | CC0 1.0 | 2026-11-25 | home-ticket-ready c |
| `freesound/552006/552006.mp3` | Twig being snapped (multiple takes) | https://freesound.org/people/ZoshP/sounds/552006/ | ZoshP | CC0 1.0 | 2026-11-25 | build-elements-wish-hands-snap a, build-elements-wish-counter-snap a |
| `freesound/447965/447965.mp3` | Twig Snap | https://freesound.org/people/jamieorpen/sounds/447965/ | jamieorpen | CC0 1.0 | 2026-11-25 | build-elements-wish-hands-snap a, build-elements-wish-packet-snap a, build-elements-wish-desk-snap a |
| `freesound/716959/716959.mp3` | Frog Croak | https://freesound.org/people/willcarpenter3/sounds/716959/ | willcarpenter3 | CC0 1.0 | 2026-11-25 | build-elements-wish-hands-frog a |
| `freesound/860166/860166.mp3` | Opening Candy Wrapper | https://freesound.org/people/G.M_Isaac/sounds/860166/ | G.M_Isaac | CC0 1.0 | 2026-11-25 | build-elements-wish-counter-crinkle a, api-endpoint-r6-3-drop a |
| `freesound/436540/436540.mp3` | Short Sharp Meow | https://freesound.org/people/Mafon2/sounds/436540/ | Mafon2 | CC0 1.0 | 2026-11-25 | build-elements-wish-counter-cat a |
| `freesound/668825/668825.mp3` | Cat trill 4 | https://freesound.org/people/MBPL/sounds/668825/ | MBPL | CC0 1.0 | 2026-11-25 | build-elements-wish-counter-cat a |
| `freesound/412017/412017.mp3` | cat meow short | https://freesound.org/people/skymary/sounds/412017/ | skymary | CC0 1.0 | 2026-11-25 | build-elements-wish-counter-cat a |
| `freesound/766760/766760.mp3` | WOODBrk_Twig Snap_ODIMog_OWISFX | https://freesound.org/people/OMogadime/sounds/766760/ | OMogadime | CC0 1.0 | 2026-11-25 | build-elements-wish-packet-snap a, build-elements-wish-packet-bend a, build-elements-wish-desk-bend a |
| `freesound/364699/364699.mp3` | Twig Snap | https://freesound.org/people/alegemaate/sounds/364699/ | alegemaate | CC0 1.0 | 2026-11-25 | build-elements-wish-packet-snap a |
| `freesound/763612/763612.mp3` | WOODBrk-Int_Twig Snap high Freq_JvZ_OwSFX | https://freesound.org/people/Joshua_van_Zyl/sounds/763612/ | Joshua_van_Zyl | CC0 1.0 | 2026-11-25 | build-elements-wish-desk-snap a |
| `freesound/322416/322416.mp3` | Twig Snap 05.wav | https://freesound.org/people/Glitchedtones/sounds/322416/ | Glitchedtones | CC0 1.0 | 2026-11-25 | build-elements-wish-desk-snap a, build-elements-wish-packet-bend a, build-elements-wish-desk-bend a |
| `freesound/369839/369839.mp3` | Cell phone vibrate, on table hard surface.wav | https://freesound.org/people/SpliceSound/sounds/369839/ | SpliceSound | CC0 1.0 | 2026-11-25 | build-elements-wish-desk-buzz a |
| `freesound/537738/537738.mp3` | iPhone Vibrate on Wood Table | https://freesound.org/people/steeltowngaming/sounds/537738/ | steeltowngaming | CC0 1.0 | 2026-11-25 | build-elements-wish-desk-buzz a |
| `freesound/83704/83704.mp3` | vibrating phone on table.wav | https://freesound.org/people/GallerShades/sounds/83704/ | GallerShades | CC0 1.0 | 2026-11-25 | build-elements-wish-desk-buzz a |
| `freesound/462095/462095.mp3` | Sparkling Star 01.wav | https://freesound.org/people/LilMati/sounds/462095/ | LilMati | CC0 1.0 | 2026-11-25 | build-elements-wish-packet-star a, shared-god-orb-star a, api-endpoint-r6-3-rare a |
| `freesound/462096/462096.mp3` | Sparkling Star 05.wav | https://freesound.org/people/LilMati/sounds/462096/ | LilMati | CC0 1.0 | 2026-11-25 | build-elements-wish-packet-star a, shared-god-orb-star a, api-endpoint-r6-3-rare a |
| `freesound/584244/584244.mp3` | Magic Stars Retro Sparkle | https://freesound.org/people/smokinghotdog/sounds/584244/ | smokinghotdog | CC0 1.0 | 2026-11-25 | build-elements-wish-packet-star a, shared-god-orb-star a |
| `freesound/699580/699580.mp3` | Electric Kettle Boil Full Sequence | https://freesound.org/people/Rudmer_Rotteveel/sounds/699580/ | Rudmer_Rotteveel | CC0 1.0 | 2026-11-25 | build-elements-label2-notes-boil a |
| `freesound/613917/613917.mp3` | Switch of my kettle | https://freesound.org/people/xkeril/sounds/613917/ | xkeril | CC0 1.0 | 2026-11-25 | build-elements-label2-notes-clickoff a |
| `freesound/528949/528949.mp3` | Cat's short purr | https://freesound.org/people/fthgurdy/sounds/528949/ | fthgurdy | CC0 1.0 | 2026-11-25 | build-elements-label2-chat-purr a |
| `freesound/263778/263778.mp3` | Purr of a cat | https://freesound.org/people/lextrack/sounds/263778/ | lextrack | CC0 1.0 | 2026-11-25 | build-elements-mixer-purr a |
| `freesound/813673/813673.mp3` | kibble poured in ceramic bowl | https://freesound.org/people/racheltwu/sounds/813673/ | racheltwu | CC0 1.0 | 2026-11-25 | build-elements-todo-bowl a |
| `freesound/862315/862315.mp3` | Close Book 1 | https://freesound.org/people/qubodup/sounds/862315/ | qubodup | CC0 1.0 | 2026-11-25 | build-elements-todo-book a |
| `freesound/399669/399669.mp3` | Close book.MP3 | https://freesound.org/people/SoundsForHim/sounds/399669/ | SoundsForHim | CC0 1.0 | 2026-11-25 | build-elements-todo-book a |
| `freesound/483320/483320.mp3` | R27-34-Fuse Burning.wav | https://freesound.org/people/craigsmith/sounds/483320/ | craigsmith | CC0 1.0 | 2026-11-25 | build-components-fireworks-fuse a |
| `freesound/750685/750685.mp3` | Firework Launch (2) | https://freesound.org/people/LukaCafuka/sounds/750685/ | LukaCafuka | CC0 1.0 | 2026-11-25 | build-components-fireworks-launch a |
| `freesound/736643/736643.mp3` | Fireworks3 | https://freesound.org/people/vialgames/sounds/736643/ | vialgames | CC0 1.0 | 2026-11-25 | build-components-fireworks-burst a |
| `freesound/212684/212684.mp3` | Firework Explosion 4 | https://freesound.org/people/deleted_user_3544904/sounds/212684/ | deleted_user_3544904 | CC0 1.0 | 2026-11-25 | build-components-fireworks-burst b |
| `freesound/552699/552699.mp3` | FRWKRec_Single Firework With City Reverb_Jaku5.wav | https://freesound.org/people/jakubp.jp/sounds/552699/ | jakubp.jp | CC0 1.0 | 2026-11-25 | build-components-fireworks-burst c |
| `freesound/140717/140717.mp3` | Firework Cluster | https://freesound.org/people/j1987/sounds/140717/ | j1987 | CC0 1.0 | 2026-11-25 | build-components-fireworks-burst d |
| `freesound/264499/264499.mp3` | Crowd Ooohs and Ahhhs in Excitement | https://freesound.org/people/noah0189/sounds/264499/ | noah0189 | CC0 1.0 | 2026-11-25 | build-components-fireworks-ooh a |
| `freesound/870651/870651.mp3` | Group Ooh 2 | https://freesound.org/people/CHallSmith/sounds/870651/ | CHallSmith | CC0 1.0 | 2026-11-25 | build-components-fireworks-ooh b |
| `freesound/245163/245163.mp3` | rohr+tüte04.wav | https://freesound.org/people/eugenkorine/sounds/245163/ | eugenkorine | CC0 1.0 | 2026-11-25 | build-components-children4-cake-pipe a |
| `freesound/854468/854468.mp3` | Lotion Bottle Squeeze | https://freesound.org/people/Randi_McRando/sounds/854468/ | Randi_McRando | CC0 1.0 | 2026-11-25 | build-components-children4-cake-pipe b |
| `freesound/144110/144110.mp3` | Page Turn 1 | https://freesound.org/people/gfrog/sounds/144110/ | gfrog | CC0 1.0 | 2026-11-27 | build-storage-notebook-turn a, build-storage-notebook-turn-back a, pages-files-r6-4-turn a |
| `freesound/665083/665083.mp3` | page_turn.mp3 | https://freesound.org/people/sunflora/sounds/665083/ | sunflora | CC0 1.0 | 2026-11-27 | build-storage-notebook-turn a, build-storage-notebook-turn-back a |
| `freesound/706208/706208.mp3` | Notepad page flips | https://freesound.org/people/Alimen6/sounds/706208/ | Alimen6 | CC0 1.0 | 2026-11-27 | build-storage-notebook-turn b, build-storage-notebook-turn-back b, pages-catchall-r6-5-tab a |
| `freesound/320148/320148.mp3` | Paper Sketchbook Page Flips 1 | https://freesound.org/people/OwlStorm/sounds/320148/ | OwlStorm | CC0 1.0 | 2026-11-27 | build-storage-notebook-open b |
| `freesound/465257/465257.mp3` | spiral notebook.wav | https://freesound.org/people/P_Chester/sounds/465257/ | P_Chester | CC0 1.0 | 2026-11-27 | build-storage-notebook-open a, build-storage-notebook-open b |
| `freesound/151203/151203.mp3` | bowling pins mono.aif | https://freesound.org/people/Bruce%20Burbank/sounds/151203/ | Bruce Burbank | CC0 1.0 | 2026-11-28 | build-shared-twice-lanes-strike a |
| `freesound/490661/490661.mp3` | Underwater scuba diver | https://freesound.org/people/davi-sh/sounds/490661/ | davi-sh | CC0 1.0 | 2026-11-28 | build-shared-sum-dive-bubbles a, pagesm-dive-bubbles a |
| `freesound/434841/434841.mp3` | Kitchen Wall Clock Ticking 2 | https://freesound.org/people/giddster/sounds/434841/ | giddster | CC0 1.0 | 2026-11-28 | build-shared-sum-zones-tick a |
| `freesound/627072/627072.mp3` | 220406_0436_washing_machine.wav | https://freesound.org/people/clothespeg/sounds/627072/ | clothespeg | CC0 1.0 | 2026-11-28 | build-shared-twice-washer-fill a |
| `freesound/735274/735274.mp3` | washing machine crank | https://freesound.org/people/mono832/sounds/735274/ | mono832 | CC0 1.0 | 2026-11-28 | build-shared-twice-washer-dial a |
| `freesound/261244/261244.mp3` | Split Flap Display | https://freesound.org/people/ngruber/sounds/261244/ | ngruber | CC0 1.0 | 2026-11-28 | router-pages-district-flaps a, router-pages-district-flaps-404 a |
| `freesound/718032/718032.mp3` | 20231229 - Duisburg station announcement ding dong | https://freesound.org/people/LG/sounds/718032/ | LG | CC0 1.0 | 2026-11-28 | router-pages-district-flaps-404 a, router-pages-district-rail-404 a |
| `freesound/817158/817158.mp3` | Rail Clicks | https://freesound.org/people/craigsmith/sounds/817158/ | craigsmith | CC0 1.0 | 2026-11-28 | router-pages-district-rail-clack a, router-pages-district-rail-404 a |
| `freesound/386429/386429.mp3` | Water + pebble | https://freesound.org/people/giddster/sounds/386429/ | giddster | CC0 1.0 | 2026-11-28 | router-pages-district-plop a |
| `freesound/422513/422513.mp3` | Swinging staff whoosh (strong) 04.wav | https://freesound.org/people/Nightflame/sounds/422513/ | Nightflame | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-sword b |
| `freesound/364531/364531.mp3` | Swords Clash - High Quality #3 | https://freesound.org/people/Christopherderp/sounds/364531/ | Christopherderp | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-sword b |
| `freesound/494797/494797.mp3` | Jacket/Cloth Rustle 9 | https://freesound.org/people/brandondelehoy/sounds/494797/ | brandondelehoy | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-sword c |
| `freesound/417035/417035.mp3` | Quick Sword Draw.mp3 | https://freesound.org/people/FunWithSound/sounds/417035/ | FunWithSound | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-sword d |
| `freesound/442769/442769.mp3` | Sword Hit | https://freesound.org/people/qubodup/sounds/442769/ | qubodup | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-sword d |
| `freesound/394179/394179.mp3` | Longbow Release 2.wav | https://freesound.org/people/saturdaysoundguy/sounds/394179/ | saturdaysoundguy | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-arrow b, concepts-conditionals-boss-arrow c |
| `freesound/391444/391444.mp3` | Arrow Whoosh 2 .R.wav | https://freesound.org/people/saturdaysoundguy/sounds/391444/ | saturdaysoundguy | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-arrow b |
| `freesound/443575/443575.mp3` | 11 Toing Flecha.wav | https://freesound.org/people/checholio/sounds/443575/ | checholio | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-arrow c |
| `freesound/536068/536068.mp3` | Bow Release Hit | https://freesound.org/people/EminYILDIRIM/sounds/536068/ | EminYILDIRIM | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-arrow d |
| `freesound/534956/534956.mp3` | ARROW_WOOD_IMPACT_SINGLE_ARCHERY_01.wav | https://freesound.org/people/JoeDinesSound/sounds/534956/ | JoeDinesSound | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-arrow d |
| `freesound/375596/375596.mp3` | Bell Tree (bell_tree_scrape1.wav) | https://freesound.org/people/sgossner/sounds/375596/ | sgossner | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-magic b |
| `freesound/802472/802472.mp3` | Whoosh - Magic disappear | https://freesound.org/people/Sadiquecat/sounds/802472/ | Sadiquecat | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-magic b, concepts-conditionals-boss-magic d |
| `freesound/796546/796546.mp3` | Mark Tree Fast Down Scale | https://freesound.org/people/mbthetd/sounds/796546/ | mbthetd | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-magic c |
| `freesound/390735/390735.mp3` | Glass Tinkle 4.mp3 | https://freesound.org/people/FunWithSound/sounds/390735/ | FunWithSound | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-magic d, router-data-cleaver-frost a |
| `freesound/403252/403252.mp3` | Taser/High Voltage discharge | https://freesound.org/people/The_Chemical_Workshop/sounds/403252/ | The_Chemical_Workshop | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-bolt c, concepts-conditionals-boss-boom d |
| `freesound/475094/475094.mp3` | thunder3.ogg | https://freesound.org/people/Josh74000MC/sounds/475094/ | Josh74000MC | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-bolt d |
| `freesound/840510/840510.mp3` | Loud Firewords Bang Cut Off | https://freesound.org/people/qubodup/sounds/840510/ | qubodup | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-boom c |
| `freesound/513694/513694.mp3` | impact-stone-heavy.wav | https://freesound.org/people/kasparsj/sounds/513694/ | kasparsj | CC0 1.0 | 2026-11-28 | concepts-conditionals-boss-boom d |
| `freesound/813120/813120.mp3` | Tiny Dog Bark | https://freesound.org/people/qubodup/sounds/813120/ | qubodup | CC0 1.0 | 2026-11-28 | build-shared-fetching-yip a |
| `freesound/630648/630648.mp3` | single bark - small to medium dog | https://freesound.org/people/haulaway/sounds/630648/ | haulaway | CC0 1.0 | 2026-11-28 | build-shared-fetching-yip b |
| `freesound/484297/484297.mp3` | Small dog bark | https://freesound.org/people/giddster/sounds/484297/ | giddster | CC0 1.0 | 2026-11-28 | build-shared-fetching-yip c |
| `freesound/827433/827433.mp3` | Dog Panting Loop | https://freesound.org/people/qubodup/sounds/827433/ | qubodup | CC0 1.0 | 2026-11-28 |  |
| `freesound/271010/271010.mp3` | Camera Shutter Click | https://freesound.org/people/Kodack/sounds/271010/ | Kodack | CC0 1.0 | 2026-11-28 | build-shared-fetching-shutter a |
| `freesound/520684/520684.mp3` | Contarex camera shutter.wav | https://freesound.org/people/Tonik1105/sounds/520684/ | Tonik1105 | CC0 1.0 | 2026-11-28 | build-shared-fetching-shutter b |
| `freesound/579884/579884.mp3` | Yunon YN500 Camera Shutter | https://freesound.org/people/yfjesse/sounds/579884/ | yfjesse | CC0 1.0 | 2026-11-28 | build-shared-fetching-shutter c |
| `freesound/595044/595044.mp3` | vintage camera flash bulb pops sound design.wav | https://freesound.org/people/adilbek_sounds/sounds/595044/ | adilbek_sounds | CC0 1.0 | 2026-11-28 |  |
| `freesound/187354/187354.mp3` | Rubber Band Snap.wav | https://freesound.org/people/baidonovan/sounds/187354/ | baidonovan | CC0 1.0 | 2026-11-28 | build-shared-fetching-hat a |
| `freesound/882279/882279.mp3` | Rubber Band Twang | https://freesound.org/people/Qvantor/sounds/882279/ | Qvantor | CC0 1.0 | 2026-11-28 | build-shared-fetching-hat b |
| `freesound/520954/520954.mp3` | Snapping-Closed an Airpods Case | https://freesound.org/people/redpanda69/sounds/520954/ | redpanda69 | CC0 1.0 | 2026-11-28 | build-shared-fetching-glasses a |
| `freesound/63532/63532.mp3` | click2.wav | https://freesound.org/people/florian_reinke/sounds/63532/ | florian_reinke | CC0 1.0 | 2026-11-28 | build-shared-fetching-glasses b |
| `freesound/528419/528419.mp3` | Rubber_Squeak_Type_03_192_Mono.wav | https://freesound.org/people/Sonicquinn/sounds/528419/ | Sonicquinn | CC0 1.0 | 2026-11-28 | build-shared-fetching-boots a |
| `freesound/505822/505822.mp3` | Dog shake.wav | https://freesound.org/people/jedg/sounds/505822/ | jedg | CC0 1.0 | 2026-11-28 | build-shared-fetching-shake a |
| `freesound/611827/611827.mp3` | Dog Collar Jingling.mp3 | https://freesound.org/people/AKFeniks/sounds/611827/ | AKFeniks | CC0 1.0 | 2026-11-28 | build-shared-fetching-shake b |
| `freesound/462660/462660.mp3` | Whining Dog | https://freesound.org/people/Breviceps/sounds/462660/ | Breviceps | CC0 1.0 | 2026-11-28 | build-shared-fetching-whine a |
| `freesound/461527/461527.mp3` | dog_whining 1.wav | https://freesound.org/people/15GPanskaBokstefflova_Nicola/sounds/461527/ | 15GPanskaBokstefflova_Nicola | CC0 1.0 | 2026-11-28 | build-shared-fetching-whine b |
| `freesound/208654/208654.mp3` | dogskitter.wav | https://freesound.org/people/luckylittleraven/sounds/208654/ | luckylittleraven | CC0 1.0 | 2026-11-28 | build-shared-fetching-scamper a, build-shared-fetching-scamper b |
| `freesound/452379/452379.mp3` | Small Bell #2 | https://freesound.org/people/steffcaffrey/sounds/452379/ | steffcaffrey | CC0 1.0 | 2026-11-29 | build-shared-fetching-ding a, shared-towers-bell a, how-it-works-goose-unlock a, how-it-works-puppy-sticker a |
| `freesound/333695/333695.mp3` | Thin bell ding 2 | https://freesound.org/people/Khrinx/sounds/333695/ | Khrinx | CC0 1.0 | 2026-11-29 | build-shared-fetching-ding b |
| `freesound/515643/515643.mp3` | ding2.wav | https://freesound.org/people/MashedTatoes2/sounds/515643/ | MashedTatoes2 | CC0 1.0 | 2026-11-29 | build-shared-fetching-ding c |
| `freesound/365479/365479.mp3` | Bathroom Tap.mp3 | https://freesound.org/people/Caitlin_100/sounds/365479/ | Caitlin_100 | CC0 1.0 | 2026-11-29 | build-shared-fetching-water a |
| `freesound/593193/593193.mp3` | Running and Dripping Tap.wav | https://freesound.org/people/dannydandanshababaloo/sounds/593193/ | dannydandanshababaloo | CC0 1.0 | 2026-11-29 | build-shared-fetching-water b, middleware-robot-3-drip a |
| `freesound/778358/778358.mp3` | Hot air balloon burner | https://freesound.org/people/YannSauvin/sounds/778358/ | YannSauvin | CC0 1.0 | 2026-11-29 | build-shared-cockpit-engine a, build-shared-orbit-engine b |
| `freesound/179362/179362.mp3` | Small Boat Engine.wav | https://freesound.org/people/lolamadeus/sounds/179362/ | lolamadeus | CC0 1.0 | 2026-11-29 | build-shared-cockpit-engine b |
| `freesound/454197/454197.mp3` | speed boat outboard motor medium engine throb2 muffled.flac | https://freesound.org/people/kyles/sounds/454197/ | kyles | CC0 1.0 | 2026-11-29 | build-shared-cockpit-engine c |
| `freesound/173007/173007.mp3` | Handbrake.wav | https://freesound.org/people/ninebilly/sounds/173007/ | ninebilly | CC0 1.0 | 2026-11-29 | build-shared-cockpit-lever a |
| `freesound/675264/675264.mp3` | S07-08 Car gear shift lever.wav | https://freesound.org/people/craigsmith/sounds/675264/ | craigsmith | CC0 1.0 | 2026-11-29 | build-shared-cockpit-lever b |
| `freesound/94127/94127.mp3` | Clank1.wav | https://freesound.org/people/BMacZero/sounds/94127/ | BMacZero | CC0 1.0 | 2026-11-29 | build-shared-cockpit-lever c |
| `freesound/818295/818295.mp3` | Handbrake Engage, Disengage | https://freesound.org/people/microman502/sounds/818295/ | microman502 | CC0 1.0 | 2026-11-29 | build-shared-cockpit-cut a |
| `freesound/573222/573222.mp3` | Pull Chain Light Switch on/off (variations) | https://freesound.org/people/ericnorcross81/sounds/573222/ | ericnorcross81 | CC0 1.0 | 2026-11-29 | build-shared-cockpit-cut b |
| `freesound/451666/451666.mp3` | school bus truck ext idle engine close shut off.flac | https://freesound.org/people/kyles/sounds/451666/ | kyles | CC0 1.0 | 2026-11-29 | build-shared-cockpit-shutoff a |
| `freesound/882932/882932.mp3` | Factory Warning Buzzer | https://freesound.org/people/Qvantor/sounds/882932/ | Qvantor | CC0 1.0 | 2026-11-29 | build-shared-cockpit-buzzer a |
| `freesound/763483/763483.mp3` | KS-20419L1 telephone buzzer | https://freesound.org/people/tt_runscript/sounds/763483/ | tt_runscript | CC0 1.0 | 2026-11-29 | build-shared-cockpit-buzzer b |
| `freesound/451674/451674.mp3` | school bus truck int buzzer alarm3.flac | https://freesound.org/people/kyles/sounds/451674/ | kyles | CC0 1.0 | 2026-11-29 | build-shared-cockpit-buzzer c |
| `freesound/506665/506665.mp3` | Wood Creak Single V10 | https://freesound.org/people/Rudmer_Rotteveel/sounds/506665/ | Rudmer_Rotteveel | CC0 1.0 | 2026-11-29 | build-shared-cockpit-creak a, router-pages-files3-map-bridge a |
| `freesound/618082/618082.mp3` | 2022-02-06 wood creak 4.wav | https://freesound.org/people/sit_walk/sounds/618082/ | sit_walk | CC0 1.0 | 2026-11-29 | build-shared-cockpit-creak b |
| `freesound/547570/547570.mp3` | Wood creaking (wooden chair) | https://freesound.org/people/PicklesSuck/sounds/547570/ | PicklesSuck | CC0 1.0 | 2026-11-29 | build-shared-cockpit-creak c |
| `freesound/730041/730041.mp3` | hobby rocket blastoff | https://freesound.org/people/reg7783/sounds/730041/ | reg7783 | CC0 1.0 | 2026-11-29 | build-shared-orbit-engine a |
| `freesound/723999/723999.mp3` | Servo motor working | https://freesound.org/people/D31V228/sounds/723999/ | D31V228 | CC0 1.0 | 2026-11-29 | build-shared-orbit-legs a, tooling-testing-robot-servo a |
| `freesound/322021/322021.mp3` | Servo motor | https://freesound.org/people/Burningmonkey/sounds/322021/ | Burningmonkey | CC0 1.0 | 2026-11-29 | build-shared-orbit-legs b |
| `freesound/534853/534853.mp3` | MetalScrape_4.wav | https://freesound.org/people/deerlord/sounds/534853/ | deerlord | CC0 1.0 | 2026-11-29 | build-shared-orbit-crash a |
| `freesound/263620/263620.mp3` | metal thud | https://freesound.org/people/zaneclampett/sounds/263620/ | zaneclampett | CC0 1.0 | 2026-11-29 | build-shared-orbit-crash b, build-shared-orbit-touchdown b |
| `freesound/341280/341280.mp3` | metal soft scrape.wav | https://freesound.org/people/taure/sounds/341280/ | taure | CC0 1.0 | 2026-11-29 | build-shared-orbit-crash c, router-data-cleaver-turn a |
| `freesound/638613/638613.mp3` | metal-thud.wav | https://freesound.org/people/CaptainYulef/sounds/638613/ | CaptainYulef | CC0 1.0 | 2026-11-29 | build-shared-orbit-touchdown a |
| `freesound/709944/709944.mp3` | Alarm clock beep | https://freesound.org/people/Squidems/sounds/709944/ | Squidems | CC0 1.0 | 2026-11-29 | build-shared-orbit-beep a |
| `freesound/136424/136424.mp3` | Alarm Clock Beep | https://freesound.org/people/mefrancis13/sounds/136424/ | mefrancis13 | CC0 1.0 | 2026-11-29 | build-shared-orbit-beep b |
| `freesound/132901/132901.mp3` | Jump Into Gravel.MP3 | https://freesound.org/people/EchoCinematics/sounds/132901/ | EchoCinematics | CC0 1.0 | 2026-11-29 | build-shared-jump-push a, build-shared-jump-land b, links-routed-hop-land a |
| `freesound/689126/689126.mp3` | Footstes sneaker jump.wav | https://freesound.org/people/Pelouta/sounds/689126/ | Pelouta | CC0 1.0 | 2026-11-29 | build-shared-jump-push b, links-routed-hop-leap a |
| `freesound/272376/272376.mp3` | Feet Land On Gravel.wav | https://freesound.org/people/danhelbling/sounds/272376/ | danhelbling | CC0 1.0 | 2026-11-29 | build-shared-jump-land a, links-routed-mine-land a |
| `freesound/693357/693357.mp3` | Glock-G4.wav | https://freesound.org/people/hollandm/sounds/693357/ | hollandm | CC0 1.0 | 2026-11-29 | build-shared-jump-star a |
| `freesound/373368/373368.mp3` | Glockenspiel - F#5 (glock_medium_G5.wav) | https://freesound.org/people/sgossner/sounds/373368/ | sgossner | CC0 1.0 | 2026-11-29 | build-shared-jump-star b |
| `freesound/699514/699514.mp3` | Coin_Drop_19 | https://freesound.org/people/Valenspire/sounds/699514/ | Valenspire | CC0 1.0 | 2026-11-29 | build-shared-opener-coin a, pages-catchall-r6-5-screw a |
| `freesound/530699/530699.mp3` | Water wave Beach Field-recording 200815_0036.wav | https://freesound.org/people/szegvari/sounds/530699/ | szegvari | CC0 1.0 | 2026-11-30 | shared-god-isle-swell a, shared-god-isle-surf a |
| `freesound/683788/683788.mp3` | Hard Impact on Sand | https://freesound.org/people/Elements-Library/sounds/683788/ | Elements-Library | CC0 1.0 | 2026-11-30 | shared-god-isle-thud a, shared-god-rock-land a, how-it-works-compiler-bend-earth a |
| `freesound/340307/340307.mp3` | OsVaDuThDustThrowThud.wav | https://freesound.org/people/The_Sean_/sounds/340307/ | The_Sean_ | CC0 1.0 | 2026-11-30 | shared-god-rock-land a, links-routed-mine-dig-dirt a, how-it-works-compiler-bend-earth a |
| `freesound/60013/60013.mp3` | Whoosh | https://freesound.org/people/qubodup/sounds/60013/ | qubodup | CC0 1.0 | 2026-11-30 | shared-god-rock-lift a, shared-god-orb-star a, shared-god-orb-spin a |
| `freesound/683101/683101.mp3` | quick woosh | https://freesound.org/people/florianreichelt/sounds/683101/ | florianreichelt | CC0 1.0 | 2026-11-30 | shared-god-orb-star a |
| `freesound/129799/129799.mp3` | balloon.wav | https://freesound.org/people/frosthardr/sounds/129799/ | frosthardr | CC0 1.0 | 2026-11-30 | shared-god-rock-balloon a |
| `freesound/235535/235535.mp3` | balloon rub.wav | https://freesound.org/people/simosco/sounds/235535/ | simosco | CC0 1.0 | 2026-11-30 | shared-god-rock-balloon a |
| `freesound/207781/207781.mp3` | Pouring Liquid.wav | https://freesound.org/people/Dvideoguy/sounds/207781/ | Dvideoguy | CC0 1.0 | 2026-11-30 | shared-god-jar-pour a |
| `freesound/371863/371863.mp3` | Rattling of Jar.wav | https://freesound.org/people/morganpurkis/sounds/371863/ | morganpurkis | CC0 1.0 | 2026-11-30 | shared-god-jar-rattle a |
| `freesound/407766/407766.mp3` | Rocks in Glass Jar.wav | https://freesound.org/people/170026/sounds/407766/ | 170026 | CC0 1.0 | 2026-11-30 | shared-god-jar-rattle a |
| `freesound/334210/334210.mp3` | Eating Biscuit | https://freesound.org/people/WasabiWielder/sounds/334210/ | WasabiWielder | CC0 1.0 | 2026-11-30 | shared-god-jar-crunch a |
| `freesound/162395/162395.mp3` | yay.mp3 | https://freesound.org/people/zut50/sounds/162395/ | zut50 | CC0 1.0 | 2026-11-30 | shared-god-cheer a |
| `freesound/393402/393402.mp3` | Group_Yay_Cheer.wav | https://freesound.org/people/Stevedrums/sounds/393402/ | Stevedrums | CC0 1.0 | 2026-11-30 | shared-god-cheer a |
| `freesound/870655/870655.mp3` | Group Yay 1 | https://freesound.org/people/CHallSmith/sounds/870655/ | CHallSmith | CC0 1.0 | 2026-11-30 | shared-god-cheer a |
| `freesound/672572/672572.mp3` | Tree Branch.wav | https://freesound.org/people/Teaganbear/sounds/672572/ | Teaganbear | CC0 1.0 | 2026-11-30 | shared-god-isle-rustle a |
| `freesound/106113/106113.mp3` | bushhit.wav | https://freesound.org/people/j1987/sounds/106113/ | j1987 | CC0 1.0 | 2026-11-30 | shared-god-isle-rustle a |
| `freesound/585744/585744.mp3` | Foley_Natural_Water_Jump_Mono.wav | https://freesound.org/people/Nox_Sound/sounds/585744/ | Nox_Sound | CC0 1.0 | 2026-12-01 | shared-god-hands-splash a |
| `freesound/637958/637958.mp3` | water movements swimming around various splashes random.flac | https://freesound.org/people/kyles/sounds/637958/ | kyles | CC0 1.0 | 2026-12-01 | shared-god-hands-paddle a |
| `freesound/527522/527522.mp3` | ppop.wav | https://freesound.org/people/Narjara/sounds/527522/ | Narjara | CC0 1.0 | 2026-12-01 | shared-god-hands-grab a |
| `freesound/497092/497092.mp3` | FX swanee whistle up.wav | https://freesound.org/people/v0idation/sounds/497092/ | v0idation | CC0 1.0 | 2026-12-01 | shared-god-hands-up a |
| `freesound/497093/497093.mp3` | FX swanee whistle down.wav | https://freesound.org/people/v0idation/sounds/497093/ | v0idation | CC0 1.0 | 2026-12-01 | shared-god-hands-down a |
| `freesound/119794/119794.mp3` | Springboard B.wav | https://freesound.org/people/lmbubec/sounds/119794/ | lmbubec | CC0 1.0 | 2026-12-01 | shared-god-hands-boing a |
| `freesound/787357/787357.mp3` | Twinkle (1) | https://freesound.org/people/Alexia205/sounds/787357/ | Alexia205 | CC0 1.0 | 2026-12-01 | shared-god-hands-stars a |
| `freesound/157541/157541.mp3` | Coconut Pop.mp3 | https://freesound.org/people/husky70/sounds/157541/ | husky70 | CC0 1.0 | 2026-12-01 | shared-god-hands-knock a |
| `freesound/390169/390169.mp3` | Scissors Snipping in Air 170427_1458 .wav | https://freesound.org/people/megashroom/sounds/390169/ | megashroom | CC0 1.0 | 2026-12-01 | shared-god-hands-snip a |
| `freesound/554419/554419.mp3` | light rain  .wav | https://freesound.org/people/bruno.auzet/sounds/554419/ | bruno.auzet | CC0 1.0 | 2026-12-01 | shared-god-hands-rain a |
| `freesound/735744/735744.mp3` | Bird - Tawny owl, female | https://freesound.org/people/Vrymaa/sounds/735744/ | Vrymaa | CC0 1.0 | 2026-12-01 | shared-god-night-owl a |
| `freesound/879957/879957.mp3` | Extinguishing Campfire | https://freesound.org/people/Guy_Personface/sounds/879957/ | Guy_Personface | CC0 1.0 | 2026-12-01 | shared-god-night-douse a |
| `freesound/556913/556913.mp3` | Rooster Crowing | https://freesound.org/people/pooky1/sounds/556913/ | pooky1 | CC0 1.0 | 2026-12-01 | shared-god-night-rooster a |
| `freesound/588401/588401.mp3` | Campfire Close Crackling Sticks.mp3 | https://freesound.org/people/FunWithSound/sounds/588401/ | FunWithSound | CC0 1.0 | 2026-12-01 | shared-god-night-crackle a |
| `freesound/617602/617602.mp3` | Brass Lamp Rubbing Mallet.wav | https://freesound.org/people/sweet_niche/sounds/617602/ | sweet_niche | CC0 1.0 | 2026-12-06 | links-navigate-r6-lamp-rub a |
| `freesound/617604/617604.mp3` | Brass Lamp Swipe Mallet.wav | https://freesound.org/people/sweet_niche/sounds/617604/ | sweet_niche | CC0 1.0 | 2026-12-06 | links-navigate-r6-lamp-rub a |
| `freesound/625602/625602.mp3` | Metal Box Impacts 5 - Singles - Loose Lid - Rattles.wav | https://freesound.org/people/alexanderdanner/sounds/625602/ | alexanderdanner | CC0 1.0 | 2026-12-06 | links-navigate-r6-lamp-rattle a |
| `freesound/208111/208111.mp3` | Poof of Smoke | https://freesound.org/people/Planman/sounds/208111/ | Planman | CC0 1.0 | 2026-12-06 | links-navigate-r6-lamp-poof a |
| `freesound/724414/724414.mp3` | Bubble Gum (Popping) | https://freesound.org/people/moodyfingers/sounds/724414/ | moodyfingers | CC0 1.0 | 2026-12-06 | links-differs-r6-gum-pop a |
| `freesound/34998/34998.mp3` | smacking and popping bubblegum 1.wav | https://freesound.org/people/cognito%20perceptu/sounds/34998/ | cognito perceptu | CC0 1.0 | 2026-12-06 | links-differs-r6-gum-pop a |
| `freesound/35032/35032.mp3` | smacking and popping bubblegum 3.wav | https://freesound.org/people/cognito%20perceptu/sounds/35032/ | cognito perceptu | CC0 1.0 | 2026-12-06 | links-differs-r6-gum-pop a |
| `freesound/532775/532775.mp3` | roller shade up.mp3 | https://freesound.org/people/twinpix/sounds/532775/ | twinpix | CC0 1.0 | 2026-12-06 | links-differs-r6-roll a |

## Internet Archive

Each item's own archive.org page carries the Creative Commons Public Domain Mark. The music items are the Library of Congress National Jukebox transfers mirrored there: every recording was made before 1926, so it is in the public domain in the United States, and every tune is traditional or by a composer who died before 1956. The LibriVox readings are public domain recordings of public domain poems. Each file was fetched into its own empty directory and copied to `raw/internet-archive/files/Audio/`.

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `internet-archive/librivox-frost-tonight-bk.mp3` | Frost To-Night (Edith M. Thomas), LibriVox weekly poem, file `frosttonight_thomas_bk_128kb.mp3` | https://archive.org/details/frost_to-night_1710.poem_librivox | LibriVox volunteer, file `bk` (Bruce Kachuk in the item's reader list) | Public Domain Mark 1.0 | 2026-11-27 |  |
| `internet-archive/librivox-mother-night-apc.mp3` | Mother Night (James Weldon Johnson), LibriVox weekly poem, file `mother_night_johnson_apc.mp3` | https://archive.org/details/mother_night_librivox | LibriVox volunteer, file `apc` | Public Domain (creativecommons.org/licenses/publicdomain) | 2026-11-27 |  |
| `internet-archive/librivox-mother-night-chip.mp3` | Mother Night (James Weldon Johnson), LibriVox weekly poem, file `mother_night_johnson_chip.mp3` | https://archive.org/details/mother_night_librivox | LibriVox volunteer, file `chip` | Public Domain (creativecommons.org/licenses/publicdomain) | 2026-11-27 |  |
| `internet-archive/librivox-letters-of-two-brides-01.mp3` | Letters of Two Brides (Honoré de Balzac, tr. Katharine Prescott Wormeley), LibriVox, chapter 1, excerpt 3:20 to 5:30 of `letters_of_two_brides_01_debalzac_64kb.mp3`, cut without re-encoding | https://archive.org/details/letters_brides_0709_librivox | Kara Shallenberg (reads Louise's letters) | Public Domain (creativecommons.org/licenses/publicdomain) | 2026-11-27 | build-storage-radio-talk b |
| `internet-archive/jukebox-69122-limehouse-blues.mp3` | Limehouse Blues (Philip Braham), Victor 1924-01-22 | https://archive.org/details/loc-jukebox-69122-limehouse-blues | Paul Whiteman Orchestra | Public Domain Mark 1.0 | 2026-11-27 | build-storage-radio-jazz a |
| `internet-archive/jukebox-656682-indiana.mp3` | Indiana (James F. Hanley), Columbia 1917-05-31 | https://archive.org/details/loc-jukebox-656682-indiana | Original Dixieland Jazz Band | Public Domain Mark 1.0 | 2026-11-27 | build-storage-radio-jazz b |
| `internet-archive/jukebox-133081-aloha-oe.mp3` | Aloha Oe (Lili'uokalani), Victor 1913-04-11 | https://archive.org/details/loc-jukebox-133081-aloha-oe | Hawaiian Quintette (Walter Kolomoku and others) | Public Domain Mark 1.0 | 2026-11-27 | build-storage-radio-mango a |
| `internet-archive/jukebox-650263-aloha-oe.mp3` | Aloha Oe (Lili'uokalani), Columbia 1914-07-28 | https://archive.org/details/loc-jukebox-650263-aloha-oe | Prince's Orchestra | Public Domain Mark 1.0 | 2026-11-27 | build-storage-radio-mango b |
| `internet-archive/jukebox-651828-my-old-kentucky-home.mp3` | My Old Kentucky Home (Stephen Foster), Columbia 1915-08-07 | https://archive.org/details/loc-jukebox-651828-my-old-kentucky-home | Louise and Ferera | Public Domain Mark 1.0 | 2026-11-27 | links-inplace-gondola-record a |
| `internet-archive/jukebox-131451-old-folks-at-home.mp3` | Old Folks at Home (Stephen Foster), Victor 1912-03-04 | https://archive.org/details/loc-jukebox-131451-old-folks-at-home | Elsie Baker | Public Domain Mark 1.0 | 2026-11-27 | build-storage-radio-oldies a |
| `internet-archive/jukebox-652836-old-folks-at-home.mp3` | Old Folks at Home (Stephen Foster), Columbia 1915-12-13 | https://archive.org/details/loc-jukebox-652836-old-folks-at-home | Taylor Trio | Public Domain Mark 1.0 | 2026-11-27 | build-storage-radio-oldies b |
| `internet-archive/jukebox-654006-arkansas-traveler.mp3` | Arkansas Traveler (traditional), Columbia 1916-05-08 | https://archive.org/details/loc-jukebox-654006-arkansas-traveler | Don Richardson, Samuel Jospe | Public Domain Mark 1.0 | 2026-11-27 | build-storage-radio-country b |
| `internet-archive/jukebox-422467-turkey-in-the-straw.mp3` | Turkey in the Straw medley (traditional), Victor 1905-06-02 | https://archive.org/details/loc-jukebox-422467-turkey-in-the-straw-medley | Vess L. Ossman | Public Domain Mark 1.0 | 2026-11-27 | build-storage-radio-country c |
| `internet-archive/jukebox-654002-devils-dream.mp3` | The Devil's Dream (traditional), Columbia 1916-05-06 | https://archive.org/details/loc-jukebox-654002-the-devil-s-dream-the-devil-s-dream-reel | Don Richardson, Samuel Jospe | Public Domain Mark 1.0 | 2026-11-27 |  |

## Button Sounds

Recorded by Josh W. Comeau, MIT licence (`node_modules/button-sounds/LICENSE`, also `public/sounds/LICENSE`). Recipes decode them from the installed `button-sounds` package and cut them at the package's own sprite times (`SPRITE_DATA`); no copy sits under `raw/`.

| Sound | Used |
| --- | --- |
| `camera-latch` | reel-cast d |
| `carson-microflip` | styling-cantina-dimmer c |
| `halo-hard` | jukebox-select d |
| `guitar-toggle-off` | build-storage-flash-lights-off a, build-shared-debug-wire-off b |
| `heated-blanket` | router-api-routes-vending-key a |
| `hi75-knob` | styling-cantina-dimmer a, how-it-works-state-graph-knob a, build-elements-mixer-notch a, build-storage-flash-notch a, build-shared-debug-detent a |
| `kvm-switch` | gumball-crank d, styling-cantina-dimmer b |
| `led-blacklight` | site-menu-ui-switch a, build-elements-todo-lamp a |
| `lock-open` | windup-wind d |
| `low-thumps` | stamp-done d, how-it-works-native-targets-phone-tap a, how-it-works-the-big-idea-seat-tap a |
| `mx-master-3` | tooling-editor-click a, tooling-testing-runner-click a, how-it-works-native-targets-debug-click a, how-it-works-state-graph-song a, how-it-works-the-big-idea-seat-click a, home-popup-tap a, reference-packages-click a, contributing-ci-checks-click a |
| `popper-dice` | bumper h |
| `ps5-dull` | error g |
| `sd-distorted` | toaster-pop d, concepts-events-toaster-lever b |
| `sd-metallic` | snap f |
| `sd-resonant` | build-elements-pinball-pull b |
| `uhk-soft` | tooling-editor-type a, router-api-routes-vending-key b, reference-cli-session-key a |
| `uhk-space` | reference-cli-session-enter a, reference-packages-enter a |
| `synth-on` | how-it-works-state-graph-like a, build-shared-debug-wire-on a |
| `tonal-on` | site-menu-open a, build-shared-debug-wire-on c |
| `tonal-off` | site-menu-close a, build-shared-debug-wire-off c |
| `rival-3-middle` | build-shared-debug-detent b |
| `treadmill-flinty` | build-shared-debug-detent c |
| `synth-off` | build-shared-debug-wire-off a |
| `guitar-toggle-on` | build-shared-debug-wire-on b |

Served whole from `public/sounds/` as press sounds for controls that look like buttons, named in `components/docs/sounds/things.ts`; these recordings are served for that alone: `rival-3`, `rival-3-middle`, `popper-dice`, `raddy-medium`, `ergo-mx`, `asus-kbd-soft`, `treadmill-flinty`, `treadmill-sharp`, `carson-microflip`, `asus-mouse`, `halo-shift`, `uhk-medium`, `hi75-soft`.

## Freesound, added for the Shared page widget and pages rounds

Each page was checked for the CC0 licence link before its high-quality preview was fetched.

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/628400/628400.mp3` | Animal footsteps on dry leaves | https://freesound.org/people/melle_teich/sounds/628400/ | melle_teich | CC0 1.0 | 2026-11-30 | build-shared-fox-paws a |
| `freesound/729438/729438.mp3` | Jump on leaves | https://freesound.org/people/Magnesus/sounds/729438/ | Magnesus | CC0 1.0 | 2026-11-30 | build-shared-fox-leap a, build-shared-fox-duck a |
| `freesound/712918/712918.mp3` | building collapse / demolition | https://freesound.org/people/greyfeather/sounds/712918/ | greyfeather | CC0 1.0 | 2026-11-30 | build-shared-block-collapse a |
| `freesound/567249/567249.mp3` | Bricks/Stones/Rocks/Gravel Falling | https://freesound.org/people/iwanPlays/sounds/567249/ | iwanPlays | CC0 1.0 | 2026-11-30 | build-shared-block-collapse a |
| `freesound/497151/497151.mp3` | Rain Underneath Umbrella | https://freesound.org/people/TariqMK/sounds/497151/ | TariqMK | CC0 1.0 | 2026-11-30 | build-shared-umbrella-rain a |
| `freesound/351411/351411.mp3` | Umbrella Open, fast | https://freesound.org/people/Kinoton/sounds/351411/ | Kinoton | CC0 1.0 | 2026-11-30 | build-shared-umbrella-open a |
| `freesound/235494/235494.mp3` | umbrella_open.wav | https://freesound.org/people/ekfink/sounds/235494/ | ekfink | CC0 1.0 | 2026-11-30 | build-shared-umbrella-open a |
| `freesound/208890/208890.mp3` | umbrella, open, close.wav | https://freesound.org/people/monotraum/sounds/208890/ | monotraum | CC0 1.0 | 2026-11-30 | build-shared-umbrella-open a, build-shared-umbrella-close a |
| `freesound/513346/513346.mp3` | Hammering Nail | https://freesound.org/people/se2001/sounds/513346/ | se2001 | CC0 1.0 | 2026-11-30 | build-shared-block-hammer a, router-pages-owl-post-tack a |
| `freesound/202102/202102.mp3` | Rattling Bones.wav | https://freesound.org/people/spookymodem/sounds/202102/ | spookymodem | CC0 1.0 | 2026-11-30 | build-shared-bones-walk a, build-shared-bones-rattle a, build-shared-bones-dance a |
| `freesound/188034/188034.mp3` | Bones 2 | https://freesound.org/people/AntumDeluge/sounds/188034/ | AntumDeluge | CC0 1.0 | 2026-11-30 | build-shared-bones-rattle a |
| `freesound/849840/849840.mp3` | shoveling-dirt | https://freesound.org/people/JeffPearson/sounds/849840/ | JeffPearson | CC0 1.0 | 2026-11-30 | build-shared-bones-dig a |
| `freesound/353907/353907.mp3` | Shovel_dirt.wav | https://freesound.org/people/dr19/sounds/353907/ | dr19 | CC0 1.0 | 2026-11-30 | build-shared-bones-dig a |
| `freesound/378799/378799.mp3` | BELL.wav | https://freesound.org/people/kgeshev/sounds/378799/ | kgeshev | CC0 1.0 | 2026-11-30 | build-shared-bones-bell a |
| `freesound/457529/457529.mp3` | Opening the sarcophagus | https://freesound.org/people/Breviceps/sounds/457529/ | Breviceps | CC0 1.0 | 2026-11-30 | build-shared-bones-coffin a |
| `freesound/389634/389634.mp3` | Wing Flap 1.wav | https://freesound.org/people/_stubb/sounds/389634/ | _stubb | CC0 1.0 | 2026-12-01 | build-shared-bones-bats a, router-pages-files3-owl-wings a |
| `freesound/389633/389633.mp3` | Wing Flap 2.wav | https://freesound.org/people/_stubb/sounds/389633/ | _stubb | CC0 1.0 | 2026-12-01 | build-shared-bones-bats a, router-pages-files3-owl-wings a |
| `freesound/561009/561009.mp3` | Light Wing Flap | https://freesound.org/people/TurboFool/sounds/561009/ | TurboFool | CC0 1.0 | 2026-12-01 | build-shared-bones-bats a, router-pages-files3-owl-wings a |
| `freesound/823182/823182.mp3` | glissando_xylophone | https://freesound.org/people/HappyPizzaBread/sounds/823182/ | HappyPizzaBread | CC0 1.0 | 2026-12-01 | build-shared-bones-all a |
| `freesound/329519/329519.mp3` | Ghost Moan 1.wav | https://freesound.org/people/SirBedlam/sounds/329519/ | SirBedlam | CC0 1.0 | 2026-11-30 | build-shared-ghost-moan a |
| `freesound/643741/643741.mp3` | Ghostly Moan.mp3 | https://freesound.org/people/SnowFightStudios/sounds/643741/ | SnowFightStudios | CC0 1.0 | 2026-11-30 | build-shared-ghost-moan a |
| `freesound/204966/204966.mp3` | creepy moan.wav | https://freesound.org/people/titsher/sounds/204966/ | titsher | CC0 1.0 | 2026-11-30 | build-shared-ghost-moan a |
| `freesound/187108/187108.mp3` | Scary "Boo!" / 05 | https://freesound.org/people/unfa/sounds/187108/ | unfa | CC0 1.0 | 2026-11-30 | build-shared-ghost-boo a |
| `freesound/685984/685984.mp3` | Keyboard typing sounds: modded Omnikey 101 | https://freesound.org/people/zrrion/sounds/685984/ | zrrion | CC0 1.0 | 2026-11-30 | build-shared-feed-typing a |
| `freesound/444372/444372.mp3` | ping pong ball.WAV | https://freesound.org/people/cj_ascoli/sounds/444372/ | cj_ascoli | CC0 1.0 | 2026-11-30 | build-shared-feed-pong a |

Files already listed above, also used by these rounds:

| File | Also used |
| --- | --- |
| `freesound/411148/411148.mp3` | build-shared-pocket-steps a |
| `freesound/689126/689126.mp3` | build-shared-pocket-jump a, build-shared-pocket-land a, links-routed-hop-leap a |
| `freesound/82027/82027.mp3` | build-shared-pocket-trip a, router-api-routes-janken-kneel a |
| `freesound/857862/857862.mp3` | build-shared-fox-log a |
| `freesound/447965/447965.mp3` | build-shared-fox-branch a |
| `freesound/264499/264499.mp3` | build-shared-block-crowd a |
| `freesound/412595/412595.mp3` | build-shared-feed-swipe a |
| `freesound/393811/393811.mp3` | build-shared-feed-throw a, pagesm-net-swing a |
| `freesound/393814/393814.mp3` | build-shared-feed-throw a, pagesm-net-swing a |
| `freesound/394101/394101.mp3` | build-shared-feed-throw a, pagesm-net-swing a |
| `freesound/481106/481106.mp3` | build-shared-feed-tail a |
| `freesound/824466/824466.mp3` | build-shared-feed-coffee a |
| `freesound/573222/573222.mp3` | build-shared-ghost-cord a |

## Freesound, added for the Shared pages round 4b (the town)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/776504/776504.mp3` | Couple of coins on wood top | https://freesound.org/people/nicoproson/sounds/776504/ | nicoproson | CC0 1.0 | 2026-12-01 | shared-r4b-town-pay a |
| `freesound/135039/135039.mp3` | Glass Bottle Clink | https://freesound.org/people/twohoursago/sounds/135039/ | twohoursago | CC0 1.0 | 2026-12-01 | shared-r4b-town-potion a |
| `freesound/145383/145383.mp3` | KeyJingle.aif | https://freesound.org/people/timgormly/sounds/145383/ | timgormly | CC0 1.0 | 2026-12-01 | shared-r4b-town-key a |
| `freesound/432996/432996.mp3` | Male Snore 2.wav | https://freesound.org/people/mattyharm/sounds/432996/ | mattyharm | CC0 1.0 | 2026-12-01 | shared-r4b-town-snore a |

Also used: `freesound/829499/829499.mp3` (shared-r4b-town-sword a), `impact/impactWood_light_000-002.ogg` (shared-r4b-town-knock a).

## Freesound, added for the Shared pages round 4a (the jump game, the museum, the pizzeria)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/667653/667653.mp3` | wooden-crate-break1.wav | https://freesound.org/people/DeltaCode/sounds/667653/ | DeltaCode | CC0 1.0 | 2026-12-01 | shared-r4a-hop-crate a |
| `freesound/442772/442772.mp3` | Slime Squish | https://freesound.org/people/qubodup/sounds/442772/ | qubodup | CC0 1.0 | 2026-12-01 | shared-r4a-hop-squish a |
| `freesound/732981/732981.mp3` | 21-PIG-NUT-CRUNCH | https://freesound.org/people/The_Sample_Workshop/sounds/732981/ | The_Sample_Workshop | CC0 1.0 | 2026-12-01 | shared-r4a-hop-crunch a |
| `freesound/788310/788310.mp3` | Key Pickup | https://freesound.org/people/RealSquink/sounds/788310/ | RealSquink | CC0 1.0 | 2026-12-01 | shared-r4a-hop-key a |
| `freesound/392482/392482.mp3` | Footsteps tap.wav | https://freesound.org/people/gpag1/sounds/392482/ | gpag1 | CC0 1.0 | 2026-12-01 | shared-r4a-heist-steps a |
| `freesound/180737/180737.mp3` | alarm_ringing.wav | https://freesound.org/people/mohomran/sounds/180737/ | mohomran | CC0 1.0 | 2026-12-01 | shared-r4a-heist-alarm a |
| `freesound/538422/538422.mp3` | Referee whistle sound.wav | https://freesound.org/people/Rosa-Orenes256/sounds/538422/ | Rosa-Orenes256 | CC0 1.0 | 2026-12-01 | shared-r4a-heist-whistle a |
| `freesound/739758/739758.mp3` | Man snoring | https://freesound.org/people/dmsoler/sounds/739758/ | dmsoler | CC0 1.0 | 2026-12-01 | shared-r4a-heist-snore a, build-shared-heist-wake a |
| `freesound/503477/503477.mp3` | Oven door - open and close | https://freesound.org/people/bolkmar/sounds/503477/ | bolkmar | CC0 1.0 | 2026-12-01 | shared-r4a-pizza-oven-open a, shared-r4a-pizza-oven-shut a |
| `freesound/448130/448130.mp3` | Vespa Driving | https://freesound.org/people/derjuli/sounds/448130/ | derjuli | CC0 1.0 | 2026-12-01 | shared-r4a-pizza-scooter a |
| `freesound/555016/555016.mp3` | Doorbell | https://freesound.org/people/oganesson/sounds/555016/ | oganesson | CC0 1.0 | 2026-12-01 | shared-r4a-pizza-doorbell a |

## Freesound, added for the Shared pages round 4b (the planets)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/437324/437324.mp3` | ice sounds 10.wav | https://freesound.org/people/creeeeak/sounds/437324/ | creeeeak | CC0 1.0 | 2026-12-01 | shared-r4b-hop-ice a |

Also used: `impact/impactMining_000-002.ogg` (shared-r4b-hop-rock a), `impact/impactMetal_light_000-002.ogg` (shared-r4b-hop-stow a).

## Freesound, added for the Shared page museum heist (the guard who wakes and chases, and the three things you lift)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/219677/219677.mp3` | Wooden Chair Move.mp3 | https://freesound.org/people/harrietniamh/sounds/219677/ | harrietniamh | CC0 1.0 | 2026-12-02 | build-shared-heist-wake a |
| `freesound/367054/367054.mp3` | slow footsteps | https://freesound.org/people/TheBuilder15/sounds/367054/ | TheBuilder15 | CC0 1.0 | 2026-12-02 | build-shared-heist-plod a |
| `freesound/444433/444433.mp3` | Picture Sliding on Wall.wav | https://freesound.org/people/MTJohnson/sounds/444433/ | MTJohnson | CC0 1.0 | 2026-12-02 | build-shared-heist-lift-painting a |
| `freesound/178177/178177.mp3` | Wine glass clink.wav | https://freesound.org/people/lmr9/sounds/178177/ | lmr9 | CC0 1.0 | 2026-12-02 | build-shared-heist-lift-gem a |
| `freesound/178178/178178.mp3` | Wine glass clink deeper.wav | https://freesound.org/people/lmr9/sounds/178178/ | lmr9 | CC0 1.0 | 2026-12-02 | build-shared-heist-lift-gem a |
| `freesound/530354/530354.mp3` | Stone.wav | https://freesound.org/people/danielpodlovics/sounds/530354/ | danielpodlovics | CC0 1.0 | 2026-12-02 | build-shared-heist-lift-egg a |
| `freesound/446846/446846.mp3` | rock knock | https://freesound.org/people/mateozugi19/sounds/446846/ | mateozugi19 | CC0 1.0 | 2026-12-02 | build-shared-heist-lift-egg a |
| `freesound/369490/369490.mp3` | PaperCrumple_01.aif | https://freesound.org/people/shatner4/sounds/369490/ | shatner4 | CC0 1.0 | 2026-12-02 | shared-towers-crumple a |

Also used: `freesound/739758/739758.mp3` (Man snoring, above) for the snort in build-shared-heist-wake a.

## Freesound, added for the Pages rounds of 2026-12-02 (add a page by adding a file)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/576959/576959.mp3` | tv click on or off.flac | https://freesound.org/people/TRP/sounds/576959/ | TRP | CC0 1.0 | 2026-12-02 | router-pages-files3-tv-on a |
| `freesound/57743/57743.mp3` | shop_door_bell.wav | https://freesound.org/people/3bagbrew/sounds/57743/ | 3bagbrew | CC0 1.0 | 2026-12-02 | router-pages-files3-shop-bell a |
| `freesound/232396/232396.mp3` | Bricks.wav | https://freesound.org/people/cejordi84/sounds/232396/ | cejordi84 | CC0 1.0 | 2026-12-02 | router-pages-files3-bricks a |

## Freesound, added for the Deploying page's "same code builds for any host" round (an editing room, a 3D-printer bench and a print shop)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/412145/412145.mp3` | Film Projector - Long Run with Finish | https://freesound.org/people/Stefan021/sounds/412145/ | Stefan021 | CC0 1.0 | 2026-12-02 | deploy-hosts-export-projector a |
| `freesound/442773/442773.mp3` | Big Water Splash | https://freesound.org/people/qubodup/sounds/442773/ | qubodup | CC0 1.0 | 2026-12-02 | deploy-hosts-export-splash a |
| `freesound/211147/211147.mp3` | 3D printer working | https://freesound.org/people/unfa/sounds/211147/ | unfa | CC0 1.0 | 2026-12-02 | deploy-hosts-slicer-fdm a |
| `freesound/383109/383109.mp3` | 3D Printer Close - Senn K6 SD 788T.WAV | https://freesound.org/people/lunchmoney/sounds/383109/ | lunchmoney | CC0 1.0 | 2026-12-02 | deploy-hosts-slicer-box a |
| `freesound/804931/804931.mp3` | Motors_Linear_Actuator_Medium_Sized | https://freesound.org/people/SoundsofTheMachine/sounds/804931/ | SoundsofTheMachine | CC0 1.0 | 2026-12-02 | deploy-hosts-slicer-resin a |
| `freesound/161217/161217.mp3` | Heatpress closing and opening.wav | https://freesound.org/people/lolamadeus/sounds/161217/ | lolamadeus | CC0 1.0 | 2026-12-02 | deploy-hosts-press-clamp a |
| `freesound/560352/560352.mp3` | Paper sheets (sliding).wav | https://freesound.org/people/Pipelenisf/sounds/560352/ | Pipelenisf | CC0 1.0 | 2026-12-02 | deploy-hosts-press-paper a |
| `freesound/404922/404922.mp3` | putting down a mug on a table.wav | https://freesound.org/people/squidge316/sounds/404922/ | squidge316 | CC0 1.0 | 2026-12-02 | deploy-hosts-press-mug a |
| `freesound/844254/844254.mp3` | Plastic Container Tap | https://freesound.org/people/Foxfire-/sounds/844254/ | Foxfire- | CC0 1.0 | 2026-12-02 | deploy-hosts-slicer-lift a |

## Freesound, added for the Links page's "a click changes only what differs" round (the wiki race's stopwatch)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/475185/475185.mp3` | Stopwatch start - stop | https://freesound.org/people/mycompasstv/sounds/475185/ | mycompasstv | CC0 1.0 | 2026-12-02 | links-inplace-wiki-watch-click a |
| `freesound/275802/275802.mp3` | Ticking Stopwatch (dry) | https://freesound.org/people/DavidJGurney/sounds/275802/ | DavidJGurney | CC0 1.0 | 2026-12-02 | links-inplace-wiki-watch-tick a |

## Freesound, added for the Pages rounds of 2026-12-02 (one file can answer many addresses)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/752284/752284.mp3` | Spin the wheel clicks | https://freesound.org/people/leocb/sounds/752284/ | leocb | CC0 1.0 | 2026-12-02 | router-pages-many2-wheel-spin a |
| `freesound/398281/398281.mp3` | Reception Bell | https://freesound.org/people/FlashTrauma/sounds/398281/ | FlashTrauma | CC0 1.0 | 2026-12-02 | router-pages-many2-service-bell a |
| `freesound/266890/266890.mp3` | Greasy Meat Slap | https://freesound.org/people/Christopherderp/sounds/266890/ | Christopherderp | CC0 1.0 | 2026-12-02 | router-pages-many2-layer-slap a, guide-order-topping a |

## Freesound, added for the Page data "slow data never holds up the page" round (a tennis match centre and a theme park)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/338122/338122.mp3` | Tennis Ball being hit | https://freesound.org/people/jacklilley/sounds/338122/ | jacklilley | CC0 1.0 | 2026-12-02 | data-stream-tennis-hit a |
| `freesound/347034/347034.mp3` | 01 small group clapping - theatre OMNI mics.wav | https://freesound.org/people/gladkiy/sounds/347034/ | gladkiy | CC0 1.0 | 2026-12-02 | data-stream-tennis-applause a |
| `freesound/709947/709947.mp3` | Caurosel Music Box | https://freesound.org/people/Squidems/sounds/709947/ | Squidems | CC0 1.0 | 2026-12-02 | data-stream-park-carousel a, testm-tune-note a |
| `freesound/635823/635823.mp3` | SPRAY CAN SHORT | https://freesound.org/people/invasormunne/sounds/635823/ | invasormunne | CC0 1.0 | 2026-12-02 | router-api-routes-graffiti-spray a |

## Freesound, added for the Pages rounds of 2026-12-02 (write a page in Markdown)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/506505/506505.mp3` | Bubbling Cauldron, A Witch Cooking | https://freesound.org/people/LilMati/sounds/506505/ | LilMati | CC0 1.0 | 2026-12-02 | router-pages-markdown3-cauldron a |
| `freesound/242867/242867.mp3` | blowing out candle.wav | https://freesound.org/people/Reitanna/sounds/242867/ | Reitanna | CC0 1.0 | 2026-12-02 | router-pages-markdown3-blow a |
| `freesound/415203/415203.mp3` | Small Animal Scurrying Through Leaves.mp3 | https://freesound.org/people/Yin_Yang_Jake007/sounds/415203/ | Yin_Yang_Jake007 | CC0 1.0 | 2026-12-02 | router-pages-markdown3-scurry a |

## Freesound, added for the Links page's "the next page is usually there before the click" round (the automatic doors and the chameleon)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/499597/499597.mp3` | Automatic Sliding Door | https://freesound.org/people/RavenWolfProds/sounds/499597/ | RavenWolfProds | CC0 1.0 | 2026-12-02 | links-early-doors-slide a |
| `freesound/264545/264545.mp3` | Fast lick.wav | https://freesound.org/s/264545/ (account since deleted) | deleted_user_4907779 | CC0 1.0 | 2026-12-02 | shared-towers-pond-lick a |

## Reused for the Pages fighter select round of 2026-12-03 (no new downloads)

| File | Also used |
| --- | --- |
| `freesound/394101/394101.mp3`, `freesound/393811/393811.mp3`, `freesound/393814/393814.mp3` | router-pages-many3-stance a |
| `kenney-impact-sounds/files/Audio/impactPunch_medium_000.ogg` to `_002.ogg` | router-pages-many3-stance a, router-api-routes-janken-shoot a |
| `freesound/475094/475094.mp3`, `freesound/513694/513694.mp3` | router-pages-many3-boss a |

## Freesound, added for the Page data "a search can live in the address" round, second try (darts, a balloon siege, a cat video and hide and seek)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/792080/792080.mp3` | Dartsboard | https://freesound.org/people/Ultra-Edward/sounds/792080/ | Ultra-Edward | CC0 1.0 | 2026-12-03 | data-search2-darts-thunk a |
| `freesound/702860/702860.mp3` | ROCKImpt_Brick25_InMotionAudio_FREESampleSunday.wav | https://freesound.org/people/InMotionAudio/sounds/702860/ | InMotionAudio | CC0 1.0 | 2026-12-03 | data-search2-siege-build a |
| `freesound/245919/245919.mp3` | Wooden blocks falling.wav | https://freesound.org/people/sophiehall3535/sounds/245919/ | sophiehall3535 | CC0 1.0 | 2026-12-03 | data-search2-siege-sell a |
| `freesound/324538/324538.mp3` | Pop Balloon 8.wav | https://freesound.org/people/deleted_user_2104797/sounds/324538/ | deleted_user_2104797 | CC0 1.0 | 2026-12-03 | data-search2-siege-pop a |
| `freesound/447699/447699.mp3` | glass - baby food jar - smashed on concrete.wav | https://freesound.org/people/Anthousai/sounds/447699/ | Anthousai | CC0 1.0 | 2026-12-03 | data-search2-cat-smash a |
| `freesound/498405/498405.mp3` | 14 - rustling leaves close.wav | https://freesound.org/people/16FHermanovaB/sounds/498405/ | 16FHermanovaB | CC0 1.0 | 2026-12-03 | data-search2-seek-bush a |
| `freesound/520146/520146.mp3` | Wooden-Barrel_One-Hit_5 | https://freesound.org/people/cwmcnutt/sounds/520146/ | cwmcnutt | CC0 1.0 | 2026-12-03 | data-search2-seek-barrel a |
| `freesound/370731/370731.mp3` | Shed door latch.mp3 | https://freesound.org/people/Jadester64/sounds/370731/ | Jadester64 | CC0 1.0 | 2026-12-03 | data-search2-seek-shed a |
| `freesound/468156/468156.mp3` | 137_SabanaBata1.wav | https://freesound.org/people/juliantoquica/sounds/468156/ | juliantoquica | CC0 1.0 | 2026-12-03 | data-search2-seek-sheet a |

## Freesound, added for the Links chameleon's soundscape (the jungle, the buzzes, the aim, the tongue, the catch and the gulp)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/653741/653741.mp3` | Peruvian Amazon birds | https://freesound.org/people/nonamethefish/sounds/653741/ | nonamethefish | CC0 1.0 | 2026-12-03 | links-early-chameleon-jungle a |
| `freesound/676675/676675.mp3` | Forest atmosphere in the morning with bird, insect, cicada, subtle dew drops on foliage and road far away at the end, recorded in Amazon rainforest | https://freesound.org/people/felix.blume/sounds/676675/ | felix.blume | CC0 1.0 | 2026-12-03 | links-early-chameleon-jungle a |
| `freesound/352057/352057.mp3` | Single House Fly | https://freesound.org/people/Kinoton/sounds/352057/ | Kinoton | CC0 1.0 | 2026-12-03 | links-early-chameleon-fly a |
| `freesound/502994/502994.mp3` | Bee_Wasp.wav | https://freesound.org/people/smytheagain/sounds/502994/ | smytheagain | CC0 1.0 | 2026-12-03 | links-early-chameleon-wasp a |
| `freesound/501015/501015.mp3` | Leather Stress 1 (Short) | https://freesound.org/people/Crinkem/sounds/501015/ | Crinkem | CC0 1.0 | 2026-12-03 | links-early-chameleon-aim a |
| `freesound/59988/59988.mp3` | SWOSH-01 44.1kHz | https://freesound.org/people/qubodup/sounds/59988/ | qubodup | CC0 1.0 | 2026-12-03 | links-early-chameleon-tongue a, links-early-chameleon-tongue b |
| `freesound/351373/351373.mp3` | TentacleSnap.mp3 | https://freesound.org/people/wilhellboy/sounds/351373/ | wilhellboy | CC0 1.0 | 2026-12-03 | links-early-chameleon-tongue a, links-early-chameleon-tongue b |
| `freesound/495117/495117.mp3` | Wet Splat 2.mp3 | https://freesound.org/people/nebulasnails/sounds/495117/ | nebulasnails | CC0 1.0 | 2026-12-03 | links-early-chameleon-catch a |
| `freesound/495118/495118.mp3` | Wet Splat 1.mp3 | https://freesound.org/people/nebulasnails/sounds/495118/ | nebulasnails | CC0 1.0 | 2026-12-03 | links-early-chameleon-catch a |
| `freesound/368711/368711.mp3` | heavy_swallow.wav | https://freesound.org/people/Mikes-MultiMedia/sounds/368711/ | Mikes-MultiMedia | CC0 1.0 | 2026-12-03 | links-early-chameleon-gulp a |

## Freesound, added for the Links cable car (the lantern, the gramophone, the signs and the ride)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/411530/411530.mp3` | Lantern swinging.wav | https://freesound.org/people/happy_boozer/sounds/411530/ | happy_boozer | CC0 1.0 | 2026-12-03 | links-inplace-gondola-push a, links-inplace-gondola-swing a |
| `freesound/350320/350320.mp3` | 071416 Victor Victrola winding two speeds.wav | https://freesound.org/people/thaighaudio/sounds/350320/ | thaighaudio | CC0 1.0 | 2026-12-03 | links-inplace-gondola-wind a |
| `freesound/556722/556722.mp3` | Record Player Needle is dropped & Vinyl crackling | https://freesound.org/people/Breviceps/sounds/556722/ | Breviceps | CC0 1.0 | 2026-12-03 | links-inplace-gondola-needle a, links-inplace-gondola-record a |
| `freesound/575239/575239.mp3` | vinyl record stop, lift needle 08.wav | https://freesound.org/people/TRP/sounds/575239/ | TRP | CC0 1.0 | 2026-12-03 | links-inplace-gondola-lift a |
| `freesound/448366/448366.mp3` | tram bell.wav | https://freesound.org/people/AmazingRolo/sounds/448366/ | AmazingRolo | CC0 1.0 | 2026-12-03 | links-inplace-gondola-bell a |
| `freesound/442493/442493.mp3` | Funicular cable car.wav | https://freesound.org/people/BonnyOrbit/sounds/442493/ | BonnyOrbit | CC0 1.0 | 2026-12-03 | links-inplace-gondola-travel a |

## Freesound, added for the Links raft (the juggling, the rocking and the paddling)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/445673/445673.mp3` | skin_pat_catch_hand_slap.wav | https://freesound.org/people/CrownieYT/sounds/445673/ | CrownieYT | CC0 1.0 | 2026-12-03 | links-inplace-raft-juggle a |
| `freesound/31574/31574.mp3` | ship_creak.mp3 | https://freesound.org/people/Walter_Odington/sounds/31574/ | Walter_Odington | CC0 1.0 | 2026-12-03 | links-inplace-raft-rock a |
| `freesound/702386/702386.mp3` | Water Paddle Splashing rowing in a canoe | https://freesound.org/people/egeexyz/sounds/702386/ | egeexyz | CC0 1.0 | 2026-12-03 | links-inplace-raft-paddle a |

## Freesound, added for the Page data "a page loads what its address names" round (the arcade hall)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/237047/237047.mp3` | Cloth Grabbing | https://freesound.org/people/j1987/sounds/237047/ | j1987 | CC0 1.0 | 2026-12-03 | data-address-arcade-grab a |
| `freesound/732173/732173.mp3` | Jumps Carpet | https://freesound.org/people/LewisEmmott5/sounds/732173/ | LewisEmmott5 | CC0 1.0 | 2026-12-03 | data-address-arcade-land a |
| `freesound/881761/881761.mp3` | CRT TV Turn On | https://freesound.org/people/Qvantor/sounds/881761/ | Qvantor | CC0 1.0 | 2026-12-03 | data-address-arcade-crt a |
| `freesound/876593/876593.mp3` | relay1.wav | https://freesound.org/people/Mihacappy/sounds/876593/ | Mihacappy | CC0 1.0 | 2026-12-03 | data-address-arcade-chase a |
| `freesound/384701/384701.mp3` | Relay and loud click | https://freesound.org/people/bassmosphere/sounds/384701/ | bassmosphere | CC0 1.0 | 2026-12-03 | data-address-arcade-row a |
| `freesound/877553/877553.mp3` | QuarterSlot | https://freesound.org/people/jinkybat/sounds/877553/ | jinkybat | CC0 1.0 | 2026-12-03 | data-address-arcade-coin a |
| `freesound/515226/515226.mp3` | popping up skateboard | https://freesound.org/people/nolimitkid/sounds/515226/ | nolimitkid | CC0 1.0 | 2026-12-04 | api2-skate-pop a |
| `freesound/196702/196702.mp3` | Skateboard Drive And Wooden Ramp.wav | https://freesound.org/people/tjandrasounds/sounds/196702/ | tjandrasounds | CC0 1.0 | 2026-12-04 | api2-skate-roll a, pages-chop-6-roll a |
| `freesound/740121/740121.mp3` | skateboard drop 1 | https://freesound.org/people/FOSSarts/sounds/740121/ | FOSSarts | CC0 1.0 | 2026-12-04 | api2-skate-land a |
| `freesound/689967/689967.mp3` | Medal clinger dropping.m4a | https://freesound.org/people/AmazingCat685/sounds/689967/ | AmazingCat685 | CC0 1.0 | 2026-12-04 | api2-skate-medal a |
| `freesound/475210/475210.mp3` | Metal Lock Rattling | https://freesound.org/people/Sheyvan/sounds/475210/ | Sheyvan | CC0 1.0 | 2026-12-04 | api2-skate-rattle a |
| `freesound/719628/719628.mp3` | Dropping boots on the floor | https://freesound.org/people/msimmonsvoice/sounds/719628/ | msimmonsvoice | CC0 1.0 | 2026-12-04 | api2-shop-boots a |
| `freesound/637099/637099.mp3` | Lantern Drop On Wood | https://freesound.org/people/jamesdrake89/sounds/637099/ | jamesdrake89 | CC0 1.0 | 2026-12-04 | api2-shop-lantern a |
| `freesound/545549/545549.mp3` | machete table metal wood clank.wav | https://freesound.org/people/rsellick/sounds/545549/ | rsellick | CC0 1.0 | 2026-12-04 | api2-shop-sword a |
| `freesound/235487/235487.mp3` | coin jangle_in hand_fast.wav | https://freesound.org/people/ekfink/sounds/235487/ | ekfink | CC0 1.0 | 2026-12-04 | api2-shop-take a |
| `freesound/446764/446764.mp3` | RocketThrustMaxx.wav | https://freesound.org/people/Maxx222/sounds/446764/ | Maxx222 | CC0 1.0 | 2026-12-04 | api-form-dock-burn a |
| `freesound/221088/221088.mp3` | 1000 Hz beeps | https://freesound.org/people/AlaskaRobotics/sounds/221088/ | AlaskaRobotics | CC0 1.0 | 2026-12-04 | api-form-dock-alarm a |
| `freesound/512479/512479.mp3` | Sci Fi Door Hydrolic Swish.wav | https://freesound.org/people/michael_grinnell/sounds/512479/ | michael_grinnell | CC0 1.0 | 2026-12-04 | api-form-dock-hatch a |
| `freesound/855977/855977.mp3` | Suction tube with fade in and pop | https://freesound.org/people/Hazelr1ver/sounds/855977/ | Hazelr1ver | CC0 1.0 | 2026-12-04 | api-form-tube-whoosh a |
| `freesound/517749/517749.mp3` | coin sliding on table.wav | https://freesound.org/people/seanhealey/sounds/517749/ | seanhealey | CC0 1.0 | 2026-12-04 | api2-shop-push a |
| `freesound/435534/435534.mp3` | Leather bag being dropped and picked up | https://freesound.org/people/vintage2005/sounds/435534/ | vintage2005 | CC0 1.0 | 2026-12-04 | api2-shop-bag a, api-form-r6-2-jolt a |
| `freesound/776504/776504.mp3` | Couple of coins on wood top | https://freesound.org/people/nicoproson/sounds/776504/ | nicoproson | CC0 1.0 | 2026-12-04 | api2-shop-coin a |

| File | Also used |
| --- | --- |
| `kenney-digital-audio/files/Audio/spaceTrash1.ogg` | data-address-arcade-comet-hit a |
| `kenney-digital-audio/files/Audio/pepSound2.ogg` | data-address-arcade-slime-hit a |
| `kenney-digital-audio/files/Audio/phaseJump1.ogg` | data-address-arcade-crab-hit a |
| `kenney-digital-audio/files/Audio/lowDown.ogg` | data-address-arcade-gameover a |

## Freesound, added for the Page data "a page loads what its address names" round (the tiny solar system)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/347576/347576.mp3` | thrusters_loop.wav | https://freesound.org/people/DJT4NN3R/sounds/347576/ | DJT4NN3R | CC0 1.0 | 2026-12-04 | data-address-planets-engine a, router-data-planets-thrust a |
| `freesound/332058/332058.mp3` | Collision | https://freesound.org/people/qubodup/sounds/332058/ | qubodup | CC0 1.0 | 2026-12-04 | data-address-planets-touch a, router-data-planets-touchdown a |
| `freesound/521588/521588.mp3` | Hiking Boot Footsteps on Gravel | https://freesound.org/people/Fission9/sounds/521588/ | Fission9 | CC0 1.0 | 2026-12-04 | data-address-planets-steps a |
| `freesound/556400/556400.mp3` | Writing pencil on paper (mono).WAV | https://freesound.org/people/y_ltr27/sounds/556400/ | y_ltr27 | CC0 1.0 | 2026-12-04 | data-address-planets-scribble a, data-address-planets-write a |

## Freesound, added for the Shared "a widget used twice" tower-defense round (the ant picnic, the penguin slide and the frog pond)

Each page was checked for the CC0 licence link before its high-quality preview was fetched.

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/153556/153556.mp3` | Waterbottle, squirt into mouth.wav | https://freesound.org/people/SpliceSound/sounds/153556/ | SpliceSound | CC0 1.0 | 2026-12-04 | shared-towers-picnic-squirt a |
| `freesound/424605/424605.mp3` | Pepper mill grinds pepper | https://freesound.org/people/Black_River_Phonogram/sounds/424605/ | Black_River_Phonogram | CC0 1.0 | 2026-12-04 | shared-towers-picnic-grind a |
| `freesound/675977/675977.mp3` | S04-30 Digging with shovel; poking ground.wav | https://freesound.org/people/craigsmith/sounds/675977/ | craigsmith | CC0 1.0 | 2026-12-04 | shared-towers-picnic-poke a |
| `freesound/535012/535012.mp3` | Crunchy Bite | https://freesound.org/people/ursenfuns/sounds/535012/ | ursenfuns | CC0 1.0 | 2026-12-04 | shared-towers-picnic-nibble a |
| `freesound/453168/453168.mp3` | footsteps in fresh snow | https://freesound.org/people/florianreichelt/sounds/453168/ | florianreichelt | CC0 1.0 | 2026-12-04 | shared-towers-snow-roll a |
| `freesound/560308/560308.mp3` | Snowball Throw.m4a | https://freesound.org/people/RoyalRose/sounds/560308/ | RoyalRose | CC0 1.0 | 2026-12-04 | shared-towers-snow-throw a |
| `freesound/378059/378059.mp3` | sfx_snowball_hit-02.wav | https://freesound.org/people/bajko/sounds/378059/ | bajko | CC0 1.0 | 2026-12-04 | shared-towers-snow-hit a |
| `freesound/150873/150873.mp3` | Pinguin Colony at Gourdin Island  in the Antarctica Peninsula | https://freesound.org/people/al.barbosa/sounds/150873/ | al.barbosa | CC0 1.0 | 2026-12-04 | shared-towers-snow-penguin a, router-data-planets-penguins a |
| `freesound/168712/168712.mp3` | Ice Cracks | https://freesound.org/people/karlis.stigis/sounds/168712/ | karlis.stigis | CC0 1.0 | 2026-12-04 | shared-towers-snow-ice a |
| `freesound/637530/637530.mp3` | fish slap ground or snow writhing wet.flac | https://freesound.org/people/kyles/sounds/637530/ | kyles | CC0 1.0 | 2026-12-04 | shared-towers-snow-fish a |
| `freesound/499004/499004.mp3` | 15. Frog jumping into water.wav | https://freesound.org/people/16G_Panska_Sand_Nikolas/sounds/499004/ | 16G_Panska_Sand_Nikolas | CC0 1.0 | 2026-12-04 | shared-towers-pond-plop a |
| `freesound/483123/483123.mp3` | Leave reed rustle | https://freesound.org/people/JonCon_Library/sounds/483123/ | JonCon_Library | CC0 1.0 | 2026-12-04 | shared-towers-pond-reeds a |
| `freesound/462440/462440.mp3` | MOSQUITO_01.wav | https://freesound.org/people/hectorsoto19/sounds/462440/ | hectorsoto19 | CC0 1.0 | 2026-12-04 | shared-towers-pond-whine a |
| `freesound/123625/123625.mp3` | Desktop hits.wav | https://freesound.org/people/LampEight/sounds/123625/ | LampEight | CC0 1.0 | 2026-12-04 | tooling-diagnostics-rack-kick a |
| `freesound/34174/34174.mp3` | pebbles in the hand.wav | https://freesound.org/people/Dalibor/sounds/34174/ | Dalibor | CC0 1.0 | 2026-12-04 | api2m-skim-pick a |
| `freesound/350430/350430.mp3` | Rock Skip | https://freesound.org/people/bevibeldesign/sounds/350430/ | bevibeldesign | CC0 1.0 | 2026-12-04 | api2m-skim-skip a |
| `freesound/178735/178735.mp3` | Rock In Water Splash-Plop 1.aif | https://freesound.org/people/jc144940/sounds/178735/ | jc144940 | CC0 1.0 | 2026-12-04 | api2m-skim-plunk a |
| `freesound/447925/447925.mp3` | Write/Draw with chalk on board | https://freesound.org/people/Breviceps/sounds/447925/ | Breviceps | CC0 1.0 | 2026-12-04 | api2m-skim-chalk a |
| `freesound/266433/266433.mp3` | Needle Scratches Tin - yt 2015 | https://freesound.org/people/y.t./sounds/266433/ | y.t. | CC0 1.0 | 2026-12-04 | contributing-docs-candy-scrape a |
| `freesound/392883/392883.mp3` | Hard Candy / Bone Crunch | https://freesound.org/people/clif_creates/sounds/392883/ | clif_creates | CC0 1.0 | 2026-12-04 | contributing-docs-candy-crack a |
| `freesound/660866/660866.mp3` | Chocolate Crumble and Snapping / Cutting | https://freesound.org/people/Finnssound/sounds/660866/ | Finnssound | CC0 1.0 | 2026-12-04 | contributing-docs-candy-free a |
| `freesound/513777/513777.mp3` | searching candies on plate.wav | https://freesound.org/people/lartti/sounds/513777/ | lartti | CC0 1.0 | 2026-12-04 | contributing-docs-candy-lay a |
| `freesound/689632/689632.mp3` | Blow2.wav | https://freesound.org/people/4Cairnz/sounds/689632/ | 4Cairnz | CC0 1.0 | 2026-12-04 | api2m-bubble-blow a, links-differs-r6-gum-blow a |
| `freesound/507006/507006.mp3` | Soap bubbles pop | https://freesound.org/people/bojan_t95/sounds/507006/ | bojan_t95 | CC0 1.0 | 2026-12-04 | api2m-bubble-pop a |

## Freesound, added for the Page data "a page loads what its address names" round, more takes (the card binder and the lookout)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/383880/383880.mp3` | Price Gun Pricing Stickers | https://freesound.org/people/deleted_user_7146007/sounds/383880/ | deleted_user_7146007 | CC0 1.0 | 2026-12-04 | datam-binder-gun a |
| `freesound/386419/386419.mp3` | Flue_Damper.wav | https://freesound.org/people/DCElliott/sounds/386419/ | DCElliott | CC0 1.0 | 2026-12-04 | datam-lookout-grab a, datam-lookout-settle a |
| `freesound/736424/736424.mp3` | Puffin sound | https://freesound.org/people/shengjung425/sounds/736424/ | shengjung425 | CC0 1.0 | 2026-12-04 | datam-lookout-puffin a |
| `freesound/23142/23142.mp3` | river otter or weasel 2006-09-17.mp3 | https://freesound.org/people/stackpool/sounds/23142/ | stackpool | CC0 1.0 | 2026-12-04 | datam-lookout-otter a |
| `freesound/763026/763026.mp3` | Bear Angry Growl | https://freesound.org/people/celldroid/sounds/763026/ | celldroid | CC0 1.0 | 2026-12-04 | datam-lookout-yeti a |

Reused, no new download: Kenney casino `card-slide-1/2/3/5` (datam-binder-pull a, datam-binder-back a) and `card-shove-2/3`, `card-place-2` (datam-binder-case a); OnlyOz's `828802` page flip (datam-binder-guide a); _stubb's `389633` wing flap (datam-lookout-dragon a).
| `freesound/180681/180681.mp3` | hotelkey.mp3 | https://freesound.org/people/emsillcox/sounds/180681/ | emsillcox | CC0 1.0 | 2026-12-04 | api2m-door-insert a |
| `freesound/324248/324248.mp3` | Card Reject Alarm.wav | https://freesound.org/people/PerMagnusLindborg/sounds/324248/ | PerMagnusLindborg | CC0 1.0 | 2026-12-04 | api2m-door-deny a |
| `freesound/796549/796549.mp3` | hotel room door | https://freesound.org/people/bruno.auzet/sounds/796549/ | bruno.auzet | CC0 1.0 | 2026-12-04 | api2m-door-unlock a, api2m-door-open a, api2m-door-shut a |
| `freesound/119451/119451.mp3` | Golf Ball Putt.wav | https://freesound.org/people/lmbubec/sounds/119451/ | lmbubec | CC0 1.0 | 2026-12-04 | linksm-golf-putt a |
| `freesound/512505/512505.mp3` | Minigolf putt, right into the hole! | https://freesound.org/people/pfranzen/sounds/512505/ | pfranzen | CC0 1.0 | 2026-12-04 | linksm-golf-cup a |
| `freesound/853279/853279.mp3` | Fishing Lure Plop Water - Game SFX (2 or 2) | https://freesound.org/people/el_boss/sounds/853279/ | el_boss | CC0 1.0 | 2026-12-04 | linksm-golf-splash a |

Reused for the bounce tree, no new download: j1987's `237047` cloth (datam-tree-crouch a), deleted_user_6479820's `393811`, `393814`, `394101` swishes (datam-tree-swish a), unfa's `857862` plank hit (datam-tree-land a), deleted_user_2104797's `164670` lock rattle (datam-tree-rattle a), Aiyumi's `244425` creaking door (datam-tree-open a).
| `freesound/629001/629001.mp3` | Marbles_Rolling on wooden floor 1.wav | https://freesound.org/people/KaleidacousticsAudio/sounds/629001/ | KaleidacousticsAudio | CC0 1.0 | 2026-12-04 | linksm-maze-roll a |
| `freesound/628994/628994.mp3` | Marbles_Bouncing on wooden floor 1.wav | https://freesound.org/people/KaleidacousticsAudio/sounds/628994/ | KaleidacousticsAudio | CC0 1.0 | 2026-12-04 | linksm-maze-stop a |
| `freesound/458136/458136.mp3` | Ball in hole.wav | https://freesound.org/people/NeatoEnt/sounds/458136/ | NeatoEnt | CC0 1.0 | 2026-12-04 | linksm-maze-drop a |
| `freesound/414366/414366.mp3` | Metal Detector Beeping | https://freesound.org/people/Amazing_Brick_Movies/sounds/414366/ | Amazing_Brick_Movies | CC0 1.0 | 2026-12-04 | linksm-beach-beep-1 a |
| `freesound/171466/171466.mp3` | metal._detector | https://freesound.org/people/Jaturo/sounds/171466/ | Jaturo | CC0 1.0 | 2026-12-04 | linksm-beach-beep-2 a, linksm-beach-beep-3 a |
| `freesound/651292/651292.mp3` | Digging in wet course sand (1) | https://freesound.org/people/f3bbbo/sounds/651292/ | f3bbbo | CC0 1.0 | 2026-12-04 | linksm-beach-dig a |
| `freesound/764655/764655.mp3` | coins jingle | https://freesound.org/people/getwecked/sounds/764655/ | getwecked | CC0 1.0 | 2026-12-04 | linksm-beach-coin a |
| `freesound/376796/376796.mp3` | Gentle Waves - Quiet Beach 2 | https://freesound.org/people/amholma/sounds/376796/ | amholma | CC0 1.0 | 2026-12-04 | linksm-beach-tide a |
| `freesound/162455/162455.mp3` | Cannonball.mp3 | https://freesound.org/people/Kastenfrosch/sounds/162455/ | Kastenfrosch | CC0 1.0 | 2026-12-04 | api2m-sea-fire a |
| `freesound/560886/560886.mp3` | WATRSpls_Big Ice Piece Drop On Water In The Woods_Jaku5.wav | https://freesound.org/people/jakubp.jp/sounds/560886/ | jakubp.jp | CC0 1.0 | 2026-12-04 | api2m-sea-splash a |
| `freesound/530163/530163.mp3` | Heavy explosion in forest debris tree falling.flac | https://freesound.org/people/wyskoj/sounds/530163/ | wyskoj | CC0 1.0 | 2026-12-04 | api2m-sea-hit a |
| `freesound/655619/655619.mp3` | bowling ball getting racked 2.wav | https://freesound.org/people/Hankof/sounds/655619/ | Hankof | CC0 1.0 | 2026-12-04 | api2m-sea-reload a |
| `freesound/265637/265637.mp3` | Small dog eating crackers | https://freesound.org/people/mewpudding101/sounds/265637/ | mewpudding101 | CC0 1.0 | 2026-12-04 | api2m-cheese-munch a |
| `freesound/742053/742053.mp3` | Dog whine | https://freesound.org/people/T_saurus/sounds/742053/ | T_saurus | CC0 1.0 | 2026-12-04 | api2m-cheese-whine a |
| `freesound/495390/495390.mp3` | Foley_Clothes_Jacket_Whoosh_Sequence_Stereo.wav | https://freesound.org/people/Nox_Sound/sounds/495390/ | Nox_Sound | CC0 1.0 | 2026-12-04 | formm-weigh-robe a |
| `freesound/108847/108847.mp3` | Headset1.wav | https://freesound.org/people/orestes910/sounds/108847/ | orestes910 | CC0 1.0 | 2026-12-04 | formm-weigh-headphones a |
| `freesound/454260/454260.mp3` | unzip leather boots, take off and drop on wood floor.flac | https://freesound.org/people/kyles/sounds/454260/ | kyles | CC0 1.0 | 2026-12-04 | formm-weigh-boots a |
| `freesound/366076/366076.mp3` | stepping on scale.wav | https://freesound.org/people/simone_ds/sounds/366076/ | simone_ds | CC0 1.0 | 2026-12-04 | formm-weigh-step a |
| `freesound/745481/745481.mp3` | 35mm Film Camera (with flash) - Shutter | https://freesound.org/people/artem_uanety/sounds/745481/ | artem_uanety | CC0 1.0 | 2026-12-04 | formm-weigh-flash a |
| `freesound/324897/324897.mp3` | Crowd Ouch.wav | https://freesound.org/people/deleted_user_2104797/sounds/324897/ | deleted_user_2104797 | CC0 1.0 | 2026-12-04 | formm-weigh-ooh a |
| `freesound/438626/438626.mp3` | G39-09-Boxing Fight Bell.wav | https://freesound.org/people/craigsmith/sounds/438626/ | craigsmith | CC0 1.0 | 2026-12-04 | formm-weigh-bell a |
| `freesound/452639/452639.mp3` | hat take off put on.wav | https://freesound.org/people/kyles/sounds/452639/ | kyles | CC0 1.0 | 2026-12-04 | formm-weigh-cap a |
| `freesound/732392/732392.mp3` | CookieDough(Scooped) | https://freesound.org/people/Haydonus/sounds/732392/ | Haydonus | CC0 1.0 | 2026-12-04 | tooling-diagnostics-parlour-scoop a |
| `freesound/427185/427185.mp3` | 55-CaeBolaHelado.wav | https://freesound.org/people/Caap/sounds/427185/ | Caap | CC0 1.0 | 2026-12-04 | tooling-diagnostics-parlour-plop a |
| `freesound/734759/734759.mp3` | tractor beam | https://freesound.org/people/drake.deweerd21/sounds/734759/ | drake.deweerd21 | CC0 1.0 | 2026-12-04 | formm-ufo-beam a |
| `freesound/513565/513565.mp3` | Cow moo #8 | https://freesound.org/people/spurioustransients/sounds/513565/ | spurioustransients | CC0 1.0 | 2026-12-04 | formm-ufo-cow a |
| `freesound/414541/414541.mp3` | Sheep Baa | https://freesound.org/people/emilyws/sounds/414541/ | emilyws | CC0 1.0 | 2026-12-04 | formm-ufo-sheep a |
| `freesound/256808/256808.mp3` | tractor-engine-start.wav | https://freesound.org/people/radwoc/sounds/256808/ | radwoc | CC0 1.0 | 2026-12-04 | formm-ufo-tractor a |
| `freesound/542690/542690.mp3` | Straw bush rustling.wav | https://freesound.org/people/BonginkosiMakhubu190225/sounds/542690/ | BonginkosiMakhubu190225 | CC0 1.0 | 2026-12-04 | formm-ufo-scarecrow a |
| `freesound/150491/150491.mp3` | CINDER BLOCK THUD IN GRASS.wav | https://freesound.org/people/djouppi10/sounds/150491/ | djouppi10 | CC0 1.0 | 2026-12-04 | formm-ufo-thud a |
| `freesound/205929/205929.mp3` | Prairie Dogs from Bad Lands-South Dakota | https://freesound.org/people/Bansemer/sounds/205929/ | Bansemer | CC0 1.0 | 2026-12-04 | tooling-diagnostics-prairie-alarm a, tooling-diagnostics-prairie-peek a |
| `freesound/854140/854140.mp3` | Mechanical, ratchet, crank, tighten, small, clicking, slow, fast | https://freesound.org/people/Oldome/sounds/854140/ | Oldome | CC0 1.0 | 2026-12-04 | linksm-time-tick a |
| `freesound/881275/881275.mp3` | Tesla Coil Arc | https://freesound.org/people/Qvantor/sounds/881275/ | Qvantor | CC0 1.0 | 2026-12-04 | linksm-time-leave a |

## Freesound, added for the Pages fighter wheel's change-of-fighter round (banner, dock landing, ship's bell, the pick locking in)

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/57280/57280.mp3` | RAH_Flapping_Fabric_3.flac | https://freesound.org/people/_earthbound_/sounds/57280/ | _earthbound_ | CC0 1.0 | 2026-12-04 | router-pages-many3-stance b |
| `freesound/428337/428337.mp3` | Canvas Dropcloth Snap 1 | https://freesound.org/people/zembacraftworks/sounds/428337/ | zembacraftworks | CC0 1.0 | 2026-12-04 | router-pages-many3-stance b |
| `freesound/428336/428336.mp3` | Canvas Dropcloth Snap 2 | https://freesound.org/people/zembacraftworks/sounds/428336/ | zembacraftworks | CC0 1.0 | 2026-12-04 | router-pages-many3-stance b |
| `freesound/463670/463670.mp3` | footsteps boots wood planks loose jump.wav | https://freesound.org/people/alec_mackay/sounds/463670/ | alec_mackay | CC0 1.0 | 2026-12-04 | router-pages-many3-stance c |
| `freesound/353233/353233.mp3` | Ship Bell Single Ring | https://freesound.org/people/Sojan/sounds/353233/ | Sojan | CC0 1.0 | 2026-12-04 | router-pages-many3-stance d |
| `freesound/665100/665100.mp3` | SHIPBELL.wav | https://freesound.org/people/chenzo55/sounds/665100/ | chenzo55 | CC0 1.0 | 2026-12-04 | router-pages-many3-stance d |
| `freesound/50735/50735.mp3` | Kitchen Drawer Close 3.wav | https://freesound.org/people/RutgerMuller/sounds/50735/ | RutgerMuller | CC0 1.0 | 2026-12-04 | router-pages-many3-stance e |
| `freesound/764597/764597.mp3` | Drawer Slamming Shut | https://freesound.org/people/elricadavis/sounds/764597/ | elricadavis | CC0 1.0 | 2026-12-04 | router-pages-many3-stance e |
| `freesound/418331/418331.mp3` (already listed above) | clipboard slaps | https://freesound.org/people/cambrianman/sounds/418331/ | cambrianman | CC0 1.0 | 2026-11-25 | also router-pages-many3-stance e |
| `freesound/761354/761354.mp3` | Anagama Kiln Pottery Fire | https://freesound.org/people/nicotep/sounds/761354/ | nicotep | CC0 1.0 | 2026-12-04 | tooling-diagnostics-kiln-fire a |
| `freesound/516922/516922.mp3` | pottery set downa nd rub.mp3 | https://freesound.org/people/mariethompson/sounds/516922/ | mariethompson | CC0 1.0 | 2026-12-04 | tooling-diagnostics-kiln-shelf a |
| `freesound/237047/237047.mp3` (already listed above) | Cloth Grabbing | https://freesound.org/people/j1987/sounds/237047/ | j1987 | CC0 1.0 | 2026-12-03 | also api2-skate-patch a |
| `freesound/653107/653107.mp3` | Foley Body impact hit shelf.wav | https://freesound.org/people/roisin.gleeson/sounds/653107/ | roisin.gleeson | CC0 1.0 | 2026-12-04 | swidget2-toes-stub a, b |
| `freesound/870630/870630.mp3` | Group Groan 1 | https://freesound.org/people/CHallSmith/sounds/870630/ | CHallSmith | CC0 1.0 | 2026-12-04 | swidget2-toes-groan a |
| `freesound/870631/870631.mp3` | Group Groan 2 | https://freesound.org/people/CHallSmith/sounds/870631/ | CHallSmith | CC0 1.0 | 2026-12-04 | swidget2-toes-groan a |
| `freesound/206164/206164.mp3` | PepperMill44.wav | https://freesound.org/people/ahill86/sounds/206164/ | ahill86 | CC0 1.0 | 2026-12-04 | shared-fold-grind a |
| `freesound/403773/403773.mp3` | 19 Sniff.wav | https://freesound.org/people/Alshred/sounds/403773/ | Alshred | CC0 1.0 | 2026-12-04 | shared-fold-sniff a |
| `freesound/479814/479814.mp3` | R01-34-Elephant trumpet.wav | https://freesound.org/people/craigsmith/sounds/479814/ | craigsmith | CC0 1.0 | 2026-12-04 | shared-fold-sneeze a |
| `freesound/148900/148900.mp3` | Flip Phone Open Close.wav | https://freesound.org/people/SpliceSound/sounds/148900/ | SpliceSound | CC0 1.0 | 2026-12-04 | shared-fold-shut a, shared-fold-open a |
| `freesound/69586/69586.mp3` | CellPhoneClose.aif | https://freesound.org/people/JamesOC/sounds/69586/ | JamesOC | CC0 1.0 | 2026-12-04 | shared-fold-shut a |
| `freesound/411221/411221.mp3` | Rustling of chips bag.wav | https://freesound.org/people/AndersHolm/sounds/411221/ | AndersHolm | CC0 1.0 | 2026-12-04 | spages3-couch-rustle a |
| `freesound/382660/382660.mp3` | Chomp on Chip.wav | https://freesound.org/people/bbrocer/sounds/382660/ | bbrocer | CC0 1.0 | 2026-12-04 | spages3-couch-crunch a |
| `freesound/393816/393816.mp3` | Crunching Chips.wav | https://freesound.org/people/TheDCHeck/sounds/393816/ | TheDCHeck | CC0 1.0 | 2026-12-04 | spages3-couch-crunch a |
| `freesound/570266/570266.mp3` | The Best Burp Sample On The Internet | https://freesound.org/people/scooterfort/sounds/570266/ | scooterfort | CC0 1.0 | 2026-12-04 | spages3-couch-burp a |
| `freesound/386772/386772.mp3` | Open_Fridge.wav | https://freesound.org/people/ken788/sounds/386772/ | ken788 | CC0 1.0 | 2026-12-04 | spages3-couch-fridge a |
| `freesound/827464/827464.mp3` | dingdong | https://freesound.org/people/jonahlpayne/sounds/827464/ | jonahlpayne | CC0 1.0 | 2026-12-04 | spages3-couch-doorbell a |
## Added for the folding phone's gamepad pair (a capybara crossing a stream to a hot spring)
Also used: `freesound/585744/585744.mp3` (Nox_Sound, CC0, row above) for shared-pad-dunk a; `freesound/637958/637958.mp3` (kyles, CC0, row above) for shared-pad-soak a; `impact/footstep_concrete_000-004.ogg` (Kenney, CC0) for shared-pad-step a and shared-pad-land a; `impact/impactSoft_medium_000-004.ogg` (Kenney, CC0) for shared-pad-land a.

## Added for the folding phone's camera and album pair (a hamster flung off its wheel)

| File | Source | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- |
| `freesound/61059/61059.mp3` | 350d shutter.wav | https://freesound.org/people/xef6/sounds/61059/ | xef6 | CC0 1.0 | 2026-12-04 | shared-snap-shutter a |
| `freesound/362817/362817.mp3` | CameraShutter.wav | https://freesound.org/people/Tony01726/sounds/362817/ | Tony01726 | CC0 1.0 | 2026-12-04 | shared-snap-shutter a |
| `freesound/46625/46625.mp3` | dropping and sliding paper.wav | https://freesound.org/people/123jorre456/sounds/46625/ | 123jorre456 | CC0 1.0 | 2026-12-04 | shared-snap-land a |
| `freesound/334198/334198.mp3` | Paper Bin Toss 1 | https://freesound.org/people/WasabiWielder/sounds/334198/ | WasabiWielder | CC0 1.0 | 2026-12-04 | shared-snap-bin a |

## Freesound, added for the Shared boombox (the tune it plays, its keys, its handle and setting it down)

The tune is an original 8-bar groove sequenced from these one-shots in `recipes/spages4-boombox-tune.json`; no song or melody is taken from anywhere.

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/581461/581461.mp3` | Fractanimal_Acoustic_Drum_Kit_Kick_7.wav | https://freesound.org/people/johnnydekk/sounds/581461/ | johnnydekk | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (kick) |
| `freesound/581469/581469.mp3` | Fractanimal_Acoustic_Drum_Kit_Snare_1.wav | https://freesound.org/people/johnnydekk/sounds/581469/ | johnnydekk | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (snare) |
| `freesound/581471/581471.mp3` | Fractanimal_Acoustic_Drum_Kit_High_Hat_1.wav | https://freesound.org/people/johnnydekk/sounds/581471/ | johnnydekk | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (hat) |
| `freesound/581474/581474.mp3` | Fractanimal_Acoustic_Drum_Kit_High_Hat_2.wav | https://freesound.org/people/johnnydekk/sounds/581474/ | johnnydekk | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (hat) |
| `freesound/581473/581473.mp3` | Fractanimal_Acoustic_Drum_Kit_High_Hat_3.wav | https://freesound.org/people/johnnydekk/sounds/581473/ | johnnydekk | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (open hat) |
| `freesound/43941/43941.mp3` | bass D1.wav | https://freesound.org/people/mat_the_glad/sounds/43941/ | mat_the_glad | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (bass D and C) |
| `freesound/43944/43944.mp3` | bass G2.wav | https://freesound.org/people/mat_the_glad/sounds/43944/ | mat_the_glad | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (bass G) |
| `freesound/43938/43938.mp3` | bass A2.wav | https://freesound.org/people/mat_the_glad/sounds/43938/ | mat_the_glad | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (bass A) |
| `freesound/794459/794459.mp3` | Upright Piano Remeau up close XY - E4 | https://freesound.org/people/Sadiquecat/sounds/794459/ | Sadiquecat | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (piano) |
| `freesound/794461/794461.mp3` | Upright Piano Remeau up close XY - F4 | https://freesound.org/people/Sadiquecat/sounds/794461/ | Sadiquecat | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (piano) |
| `freesound/794463/794463.mp3` | Upright Piano Remeau up close XY - G4 | https://freesound.org/people/Sadiquecat/sounds/794463/ | Sadiquecat | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (piano) |
| `freesound/794432/794432.mp3` | Upright Piano Remeau up close XY - A4 | https://freesound.org/people/Sadiquecat/sounds/794432/ | Sadiquecat | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (piano) |
| `freesound/794433/794433.mp3` | Upright Piano Remeau up close XY - B4 | https://freesound.org/people/Sadiquecat/sounds/794433/ | Sadiquecat | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (piano) |
| `freesound/794436/794436.mp3` | Upright Piano Remeau up close XY - C5 | https://freesound.org/people/Sadiquecat/sounds/794436/ | Sadiquecat | CC0 1.0 | 2026-12-04 | spages4-boombox-tune a (piano) |
| `freesound/403247/403247.mp3` | Tape Deck Buttons and Switches | https://freesound.org/people/Nekkowe/sounds/403247/ | Nekkowe | CC0 1.0 | 2026-12-04 | spages4-boombox-play a, spages4-boombox-stop a |
| `freesound/454115/454115.mp3` | plastic case pickup handling handle rattle.flac | https://freesound.org/people/kyles/sounds/454115/ | kyles | CC0 1.0 | 2026-12-04 | spages4-boombox-lift a |
| `freesound/451327/451327.mp3` | bucket plastic down on hard surface thud on offmic India.flac | https://freesound.org/people/kyles/sounds/451327/ | kyles | CC0 1.0 | 2026-12-04 | spages4-boombox-set-down a |

## Freesound, added for the Deploying page's "ready files" pocket watch

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/847217/847217.mp3` | Antique Pocket Watch Ticking and Winding | https://freesound.org/people/apintofmild/sounds/847217/ | apintofmild | CC0 1.0 | 2026-12-05 | deploying2-ready-wind a |
| `freesound/842492/842492.mp3` | Paper Shuffle and Slide noises | https://freesound.org/people/khenshom/sounds/842492/ | khenshom | CC0 1.0 | 2026-12-05 | deploying2-ready-slide a |
| `freesound/257518/257518.mp3` | Scribble_short.wav | https://freesound.org/people/waldram/sounds/257518/ | waldram | CC0 1.0 | 2026-12-05 | deploying2-ready-write a |
| `freesound/520514/520514.mp3` | Small servo (arduino) | https://freesound.org/people/gpag1/sounds/520514/ | gpag1 | CC0 1.0 | 2026-12-05 | testing2-arm-servo a |
| `freesound/520435/520435.mp3` | Texting - Tapping screen with Index finger (Samsung smartphone) | https://freesound.org/people/mondofred/sounds/520435/ | mondofred | CC0 1.0 | 2026-12-05 | testing2-arm-tap a |
| `freesound/17468/17468.mp3` | buzzer of car wash.wav | https://freesound.org/people/cognito%20perceptu/sounds/17468/ | cognito perceptu | CC0 1.0 | 2026-12-05 | testing2-arm-buzz a |
| `freesound/637157/637157.mp3` | atm cash machine beep.flac | https://freesound.org/people/kyles/sounds/637157/ | kyles | CC0 1.0 | 2026-12-05 | testing2-arm-beep a |
| `freesound/365527/365527.mp3` | Pulling books from a bookcase.mp3 | https://freesound.org/people/Caitlin_100/sounds/365527/ | Caitlin_100 | CC0 1.0 | 2026-12-05 | data2-book-pull a, how-it-works-lazy-chunks-book-land a |
| `freesound/191587/191587.mp3` | texture book cover(s).wav | https://freesound.org/people/Yuval/sounds/191587/ | Yuval | CC0 1.0 | 2026-12-05 | data2-book-turn a |
| `freesound/249578/249578.mp3` | Sticking/Unsticking a sticker | https://freesound.org/people/PhilllChabbb/sounds/249578/ | PhilllChabbb | CC0 1.0 | 2026-12-05 | data2-book-stick a, pages-files-r6-4-stick a, pages-files-r6-4-peel b |
| `freesound/642748/642748.mp3` | CLOCKMech_pomodoro timer winding fast_Sauli.wav | https://freesound.org/people/Sauli/sounds/642748/ | Sauli | CC0 1.0 | 2026-12-05 | links2-navigate-pomo-wind a |
| `freesound/468081/468081.mp3` | Egg Timer, Ticking, Ringing | https://freesound.org/people/Kinoton/sounds/468081/ | Kinoton | CC0 1.0 | 2026-12-05 | links2-navigate-pomo-tick a, links2-navigate-pomo-ring a |
| `freesound/543462/543462.mp3` | 200088_RossJuterbock_Breaking Crackerbread.wav | https://freesound.org/people/RossJuterbock/sounds/543462/ | RossJuterbock | CC0 1.0 | 2026-12-05 | links2-navigate-cookie-crack a, links2-navigate-cookie-snap a |
| `freesound/118617/118617.mp3` | slipping paper under a door or anywhere.WAV | https://freesound.org/people/krb21/sounds/118617/ | krb21 | CC0 1.0 | 2026-12-05 | links2-navigate-cookie-slip a |
| `freesound/324248/324248.mp3` | Card Reject Alarm.wav | https://freesound.org/people/PerMagnusLindborg/sounds/324248/ | PerMagnusLindborg | CC0 1.0 | 2026-12-05 | links2-navigate-gate-refuse a |
| `freesound/656608/656608.mp3` | Door beetwen wagons - presurized - open - close - slide - train .wav | https://freesound.org/people/ValentinPetiteau/sounds/656608/ | ValentinPetiteau | CC0 1.0 | 2026-12-05 | links2-navigate-gate-paddles a |

## Freesound, added for the API routes page's scratch card

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/127979/127979.mp3` | Scratching Paper.mp3 | https://freesound.org/people/Henaway/sounds/127979/ | Henaway | CC0 1.0 | 2026-12-05 | api3-scratch-rub a |
| `freesound/580375/580375.mp3` | Challenge Coin Knocks and Placement.wav | https://freesound.org/people/Vanalosswen/sounds/580375/ | Vanalosswen | CC0 1.0 | 2026-12-05 | api3-scratch-down a |
| `freesound/841390/841390.mp3` | Flicking a playing card | https://freesound.org/people/PhenixTheCat/sounds/841390/ | PhenixTheCat | CC0 1.0 | 2026-12-05 | api3-scratch-flick a |
| `freesound/693542/693542.mp3` | Splooshes 2 | https://freesound.org/people/dannyraye/sounds/693542/ | dannyraye | CC0 1.0 | 2026-12-05 | editor2-pane-splash a |
| `freesound/831894/831894.mp3` | Lazy Susan Revolving Tray | https://freesound.org/people/Filmscore/sounds/831894/ | Filmscore | CC0 1.0 | 2026-12-05 | data2-susan-turn a |
| `freesound/322407/322407.mp3` | Stacking Plates In Kitchen Cupboard.wav | https://freesound.org/people/Glitchedtones/sounds/322407/ | Glitchedtones | CC0 1.0 | 2026-12-05 | data2-susan-clink a |
| `freesound/336381/336381.mp3` | Writing_Pencil_01.wav | https://freesound.org/people/moai15/sounds/336381/ | moai15 | CC0 1.0 | 2026-12-05 | data2-susan-pencil a |

## Freesound and Kenney, added for the API routes page's brightness setup screen

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/655501/655501.mp3` | Wind in a pine tree, constant, with some birds and cricket, slight gust of wind at the evening in a little woods in the forest in New Mexico | https://freesound.org/people/felix.blume/sounds/655501/ | felix.blume | CC0 1.0 | 2026-12-05 | api3-dusk-evening a |
| `kenney-interface-sounds/files/Audio/error_006.ogg` | Interface Sounds, error_006 | https://kenney.nl/assets/interface-sounds | Kenney | CC0 1.0 | already in the repo | api3-dusk-deny a |

## Freesound, added for the Diagnostics page's drum kit

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/614398/614398.mp3` | KICK_NATURAL2.wav | https://freesound.org/people/jannevse/sounds/614398/ | jannevse | CC0 1.0 | 2026-12-05 | diag2-warn-drums-kick a |
| `freesound/614402/614402.mp3` | SNARE_natural_full_strong_hit_1.wav | https://freesound.org/people/jannevse/sounds/614402/ | jannevse | CC0 1.0 | 2026-12-05 | diag2-warn-drums-snare a |
| `freesound/614408/614408.mp3` | TOM_HIGH_natural1.wav | https://freesound.org/people/jannevse/sounds/614408/ | jannevse | CC0 1.0 | 2026-12-05 | diag2-warn-drums-tom a |
| `freesound/614407/614407.mp3` | TOM_FLOOR_low_natural_1.wav | https://freesound.org/people/jannevse/sounds/614407/ | jannevse | CC0 1.0 | 2026-12-05 | diag2-warn-drums-floor a |
| `freesound/614383/614383.mp3` | CRASH_HIT_short1.wav | https://freesound.org/people/jannevse/sounds/614383/ | jannevse | CC0 1.0 | 2026-12-05 | diag2-warn-drums-crash a |
| `freesound/614391/614391.mp3` | HIHAT_acccent1jazzy1.wav | https://freesound.org/people/jannevse/sounds/614391/ | jannevse | CC0 1.0 | 2026-12-05 | diag2-warn-drums-hihat a |

## Freesound, added for the Type checking page's skywriter

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/648720/648720.mp3` | Bi-plane flyby.wav | https://freesound.org/people/itinerantmonk108/sounds/648720/ | itinerantmonk108 | CC0 1.0 | 2026-12-05 | types2-sky-engine a |
| `freesound/424871/424871.mp3` | Sound of crickets at night | https://freesound.org/people/joanaseabra/sounds/424871/ | joanaseabra | CC0 1.0 | 2026-12-05 | types2-sky-crickets a |
| `freesound/557125/557125.mp3` | MaleVoiceWoohoo.wav | https://freesound.org/people/melisandepope/sounds/557125/ | melisandepope | CC0 1.0 | 2026-12-05 | types2-sky-woohoo a |
| `freesound/641389/641389.mp3` | Big Metal Shine 01.m4a | https://freesound.org/people/WhiteFire43/sounds/641389/ | WhiteFire43 | CC0 1.0 | 2026-12-05 | design2-costs-blade-grab a |
| `freesound/743259/743259.mp3` | Short Rusty Metal Scrape | https://freesound.org/people/qubodup/sounds/743259/ | qubodup | CC0 1.0 | 2026-12-05 | design2-costs-blade-turn a |
| `freesound/873306/873306.mp3` | Various Domino Falling | https://freesound.org/people/Robo9418/sounds/873306/ | Robo9418 | CC0 1.0 | 2026-12-05 | idea2-arrive-clack a, idea2-arrive-knock a, idea2-arrive-crash a, idea2-arrive-stand a |
| `freesound/488017/488017.mp3` | Crosswalk_Button_01.wav | https://freesound.org/people/BenDrain/sounds/488017/ | BenDrain | CC0 1.0 | 2026-12-05 | design2-plan-crossing-push a |
| `freesound/854887/854887.mp3` | Pilsen Street Crossing Signal Clicking | https://freesound.org/people/qubodup/sounds/854887/ | qubodup | CC0 1.0 | 2026-12-05 | design2-plan-crossing-tick a |
| `freesound/840321/840321.mp3` | Wooden Short Click! | https://freesound.org/people/Robo9418/sounds/840321/ | Robo9418 | CC0 1.0 | 2026-12-05 | resuming2-sticks-lift a |
| `freesound/855313/855313.mp3` | Wooden Stick Taps | https://freesound.org/people/GammaGool/sounds/855313/ | GammaGool | CC0 1.0 | 2026-12-05 | resuming2-sticks-land a |
| `freesound/773759/773759.mp3` | Small Sticks Drop | https://freesound.org/people/IENBA/sounds/773759/ | IENBA | CC0 1.0 | 2026-12-05 | resuming2-sticks-rattle a |
| `freesound/574860/574860.mp3` | Digging dirt chopping 05.flac | https://freesound.org/people/TRP/sounds/574860/ | TRP | CC0 1.0 | 2026-12-05 | payload2-ships-dig-dirt a |
| `freesound/233633/233633.mp3` | Pickaxe #1.wav | https://freesound.org/people/abstraktgeneriert/sounds/233633/ | abstraktgeneriert | CC0 1.0 | 2026-12-05 | payload2-ships-dig-stone a |
| `freesound/233630/233630.mp3` | Pickaxe #2.wav | https://freesound.org/people/abstraktgeneriert/sounds/233630/ | abstraktgeneriert | CC0 1.0 | 2026-12-05 | payload2-ships-dig-gold a |
| `freesound/570976/570976.mp3` | Stone Drop on Grass 3.wav | https://freesound.org/people/dichardson/sounds/570976/ | dichardson | CC0 1.0 | 2026-12-05 | payload2-ships-dig-land a |
| `freesound/669720/669720.mp3` | envelope opened.wav | https://freesound.org/people/vestibule-door/sounds/669720/ | vestibule-door | CC0 1.0 | 2026-12-05 | payload2-secret-gala-flap a |
| `freesound/843344/843344.mp3` | Card slide | https://freesound.org/people/BapttX/sounds/843344/ | BapttX | CC0 1.0 | 2026-12-05 | payload2-secret-gala-card a |
| `freesound/478414/478414.mp3` | Concert audience applause 1 | https://freesound.org/people/thaighaudio/sounds/478414/ | thaighaudio | CC0 1.0 | 2026-12-05 | payload2-secret-gala-applause a |
| `freesound/444431/444431.mp3` | Sliding Envelope.wav | https://freesound.org/people/MTJohnson/sounds/444431/ | MTJohnson | CC0 1.0 | 2026-12-05 | payload2-secret-gala-close a |
| `freesound/730381/730381.mp3` | Checkmark Scratch | https://freesound.org/people/Foxfire-/sounds/730381/ | Foxfire- | CC0 1.0 | 2026-12-05 | native2-same-tick a |
| `freesound/271010/271010.mp3` | Camera Shutter Click | https://freesound.org/people/Kodack/sounds/271010/ | Kodack | CC0 1.0 | 2026-12-05 | native2-same-shutter a |
| `freesound/650472/650472.mp3` | Eraser-Notebook.wav | https://freesound.org/people/Paulabej/sounds/650472/ | Paulabej | CC0 1.0 | 2026-12-05 | native2-same-rub a |
| `freesound/776155/776155.mp3` | SFX-Dry Grass,Hay,Movement | https://freesound.org/people/soundandmelodies/sounds/776155/ | soundandmelodies | CC0 1.0 | 2026-12-05 | compiler2-pieces-zebra-grab a |
| `freesound/752136/752136.mp3` | Horse chewing cud. 0.5m away | https://freesound.org/people/gsparrysound/sounds/752136/ | gsparrysound | CC0 1.0 | 2026-12-05 | compiler2-pieces-zebra-munch a |
| `freesound/383863/383863.mp3` | Plastic Click Hit | https://freesound.org/people/deleted_user_7146007/sounds/383863/ | deleted_user_7146007 | CC0 1.0 | 2026-12-05 | lazy2-pays-plug a |
| `freesound/861707/861707.mp3` | Handheld Electric Blower | https://freesound.org/people/Robo9418/sounds/861707/ | Robo9418 | CC0 1.0 | 2026-12-05 | lazy2-pays-blow-ring a, lazy2-pays-blow-castle a |
| `freesound/415518/415518.mp3` | Painting, many short brush strokes | https://freesound.org/people/krokoi63/sounds/415518/ | krokoi63 | CC0 1.0 | 2026-12-05 | graph2-follow-fruit-stroke a |
| `freesound/221089/221089.mp3` | squishy oobleck goo | https://freesound.org/people/AlaskaRobotics/sounds/221089/ | AlaskaRobotics | CC0 1.0 | 2026-12-05 | graph2-follow-fruit-dip a |
| `freesound/385893/385893.mp3` | View Master Sounds | https://freesound.org/people/PimJanssen/sounds/385893/ | PimJanssen | CC0 1.0 | 2026-12-05 | diag2-warn-viewer-down a, diag2-warn-viewer-up a |
| `freesound/94127/94127.mp3` | Clank1.wav | https://freesound.org/people/BMacZero/sounds/94127/ | BMacZero | CC0 1.0 | 2026-12-05 | data2-slots-lever a |
| `freesound/94129/94129.mp3` | LightClunk1.wav | https://freesound.org/people/BMacZero/sounds/94129/ | BMacZero | CC0 1.0 | 2026-12-05 | data2-slots-stop a, router-data-planets-touchdown a |
| `freesound/499767/499767.mp3` | Slot machine in a small casino (Chile) | https://freesound.org/people/felix.blume/sounds/499767/ | felix.blume | CC0 1.0 | 2026-12-05 | data2-slots-coins a |
| `freesound/488078/488078.mp3` | Footsteps_Pavement_Single_01.wav | https://freesound.org/people/BenDrain/sounds/488078/ | BenDrain | CC0 1.0 | 2026-12-05 | testing2-bell-steps a |
| `freesound/488080/488080.mp3` | Footsteps_Pavement_Single_03.wav | https://freesound.org/people/BenDrain/sounds/488080/ | BenDrain | CC0 1.0 | 2026-12-05 | testing2-bell-steps a |
| `freesound/488081/488081.mp3` | Footsteps_Pavement_Single_02.wav | https://freesound.org/people/BenDrain/sounds/488081/ | BenDrain | CC0 1.0 | 2026-12-05 | testing2-bell-steps a |
| `freesound/479992/479992.mp3` | R09-13-Apartment Buzzer.wav | https://freesound.org/people/craigsmith/sounds/479992/ | craigsmith | CC0 1.0 | 2026-12-05 | testing2-bell-buzz a |
| `freesound/264995/264995.mp3` | Intercom static and buttons.wav | https://freesound.org/people/sethlind/sounds/264995/ | sethlind | CC0 1.0 | 2026-12-05 | testing2-bell-reply a |
| `freesound/503227/503227.mp3` | cellophane | https://freesound.org/people/singerevita/sounds/503227/ | singerevita | CC0 1.0 | 2026-12-05 | testing2-bell-crinkle a |
| `freesound/151216/151216.mp3` | Crumpling Plastic | https://freesound.org/people/OwlStorm/sounds/151216/ | OwlStorm | CC0 1.0 | 2026-12-05 | testing2-bell-crinkle a |
| `freesound/862193/862193.mp3` | microwave switch knob click dial select turn satisfying mechanical control foley kitchen zoom-h5 xy-microphone_ | https://freesound.org/people/dimapain/sounds/862193/ | dimapain | CC0 1.0 | 2026-12-05 | diag2-warn-floss-dial a |
| `freesound/125401/125401.mp3` | Electric Motor Whir.aif | https://freesound.org/people/jasonLON/sounds/125401/ | jasonLON | CC0 1.0 | 2026-12-05 | diag2-warn-floss-spin a |

## Freesound, added for the API routes page's office bin

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/82375/82375.mp3` | paper crush short 4.wav | https://freesound.org/people/gynation/sounds/82375/ | gynation | CC0 1.0 | 2026-12-05 | api3-bin-grab a |
| `freesound/152993/152993.mp3` | shoot and score.wav | https://freesound.org/people/victoriarey91/sounds/152993/ | victoriarey91 | CC0 1.0 | 2026-12-05 | api3-bin-in a |
| `freesound/409848/409848.mp3` | Papel choca | https://freesound.org/people/Pipe98x/sounds/409848/ | Pipe98x | CC0 1.0 | 2026-12-05 | api3-bin-floor a |
| `freesound/275802/275802.mp3` | Ticking Stopwatch (dry) | https://freesound.org/people/DavidJGurney/sounds/275802/ | DavidJGurney | CC0 1.0 | 2026-12-05 | api3-bin-tick a |
| `freesound/475185/475185.mp3` | Stopwatch start - stop | https://freesound.org/people/mycompasstv/sounds/475185/ | mycompasstv | CC0 1.0 | 2026-12-05 | api3-bin-click a |
| `freesound/751055/751055.mp3` | pen (marker pen) writes on paper | https://freesound.org/people/SSkiba88/sounds/751055/ | SSkiba88 | CC0 1.0 | 2026-12-05 | api3-bin-write a, router-api-routes-popwrap-write a |
| `freesound/344698/344698.mp3` | Bubblewrap_pop_plastic.wav | https://freesound.org/people/Jamitch2/sounds/344698/ | Jamitch2 | CC0 1.0 | 2026-12-05 | router-api-routes-popwrap-pop a |
| `freesound/461875/461875.mp3` | 17_stamp, rubber, plastic.wav | https://freesound.org/people/15FPanska_KristynaHaupt/sounds/461875/ | 15FPanska_KristynaHaupt | CC0 1.0 | 2026-12-05 | router-api-routes-popwrap-stamp a, api-form-r6-2-stamp a |
| `freesound/620026/620026.mp3` | Mallory_Lowe_003_jenga.wav | https://freesound.org/people/mjl1551/sounds/620026/ | mjl1551 | CC0 1.0 | 2026-12-05 | idea2-tower-crash a |
| `freesound/749304/749304.mp3` | GAMEMisc_Jenga Stones Several Falling 01_PF_365 DAYS OF SOUND | https://freesound.org/people/itmightgetloud/sounds/749304/ | itmightgetloud | CC0 1.0 | 2026-12-05 | idea2-tower-pull a |
| `freesound/772085/772085.mp3` | mixing wood pieces | https://freesound.org/people/itinerantmonk108/sounds/772085/ | itinerantmonk108 | CC0 1.0 | 2026-12-05 | idea2-tower-stuck a, idea2-tower-gather a |
| `freesound/477957/477957.mp3` | Overhead_Projector_Putting_Transparency_On.wav | https://freesound.org/people/Duesenbert/sounds/477957/ | Duesenbert | CC0 1.0 | 2026-12-05 | deploying2-hosts-lift a, deploying2-hosts-lay a |
| `freesound/376195/376195.mp3` | toy ratchet | https://freesound.org/people/monotraum/sounds/376195/ | monotraum | CC0 1.0 | 2026-12-05 | graph2-chain-car-wind a |
| `freesound/515386/515386.mp3` | Little spring toy car 1 | https://freesound.org/people/caiogracco/sounds/515386/ | caiogracco | CC0 1.0 | 2026-12-05 | graph2-chain-car-go a |
| `freesound/590432/590432.mp3` | SFX_STICKERRIPPER_thumb_08 | https://freesound.org/people/MrFossy/sounds/590432/ | MrFossy | CC0 1.0 | 2026-12-05 | graph2-chain-car-peel a |
| `freesound/628997/628997.mp3` | Marbles_Hitting each other.wav | https://freesound.org/people/KaleidacousticsAudio/sounds/628997/ | KaleidacousticsAudio | CC0 1.0 | 2026-12-05 | resuming2-marbles-clack a |
| `freesound/490913/490913.mp3` | Marble Roll.mp3 | https://freesound.org/people/JuandreSound/sounds/490913/ | JuandreSound | CC0 1.0 | 2026-12-05 | resuming2-marbles-roll a |

## Freesound, added for the API routes page's treehouse

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/621234/621234.mp3` | Someone knock on door (4 knocks).mp3 | https://freesound.org/people/AUDACITIER/sounds/621234/ | AUDACITIER | CC0 1.0 | 2026-12-05 | api3-tree-knock a |
| `freesound/544046/544046.mp3` | Paper_Hitting_Ground4.wav | https://freesound.org/people/Firecat_the_potato_YT/sounds/544046/ | Firecat_the_potato_YT | CC0 1.0 | 2026-12-05 | api3-tree-drop a |
| `freesound/502505/502505.mp3` | Wood Creak Single V1 | https://freesound.org/people/Rudmer_Rotteveel/sounds/502505/ | Rudmer_Rotteveel | CC0 1.0 | 2026-12-05 | api3-tree-creak a |
| `freesound/502511/502511.mp3` | Wood Creak Single V3 | https://freesound.org/people/Rudmer_Rotteveel/sounds/502511/ | Rudmer_Rotteveel | CC0 1.0 | 2026-12-05 | api3-tree-creak a |
| `freesound/502504/502504.mp3` | Wood Creak Single V2 | https://freesound.org/people/Rudmer_Rotteveel/sounds/502504/ | Rudmer_Rotteveel | CC0 1.0 | 2026-12-05 | api3-tree-creak a |
| `freesound/330395/330395.mp3` | Wooden Entrance Door Close Slam | https://freesound.org/people/dav0r/sounds/330395/ | dav0r | CC0 1.0 | 2026-12-05 | api3-tree-slam a |

## Added for the Lazy chunks chalk slate

| `freesound/561830/561830.mp3` | chalk on wooden slate | https://freesound.org/people/Diegolar/sounds/561830/ | Diegolar | CC0 1.0 | 2026-12-05 | lazy2-crosses-chalk a |
| `freesound/464900/464900.mp3` | Picking Up Dropping Paper Sheet | https://freesound.org/people/DoctorBambi/sounds/464900/ | DoctorBambi | CC0 1.0 | 2026-12-05 | deploying2-ready-arrive a |
| `freesound/632474/632474.mp3` | Putting a pencil on paper to write | https://freesound.org/people/ani_music/sounds/632474/ | ani_music | CC0 1.0 | 2026-12-05 | deploying2-ready-pencil a |
| `freesound/173079/173079.mp3` | bold-pen-stroke.wav | https://freesound.org/people/deameon1427/sounds/173079/ | deameon1427 | CC0 1.0 | 2026-12-05 | deploying2-ready-ink a |

## Added for Type checking's weapon shop

| `freesound/545549/545549.mp3` | machete table metal wood clank.wav | https://freesound.org/people/rsellick/sounds/545549/ | rsellick | CC0 1.0 | 2026-12-05 | tooling-type-checking-shop-sword a |
| `freesound/776504/776504.mp3` | Couple of coins on wood top | https://freesound.org/people/nicoproson/sounds/776504/ | nicoproson | CC0 1.0 | 2026-12-05 | tooling-type-checking-shop-pour a, tooling-type-checking-shop-coins a |
| `freesound/235487/235487.mp3` | coin jangle_in hand_fast.wav | https://freesound.org/people/ekfink/sounds/235487/ | ekfink | CC0 1.0 | 2026-12-05 | tooling-type-checking-shop-rattle a |
| `freesound/495547/495547.mp3` | Sound of Roomba robot vacuum cleaner cleaning and entering the battery station | https://freesound.org/people/IlseHimschoot/sounds/495547/ | IlseHimschoot | CC0 1.0 | 2026-12-05 | how-it-works-the-big-idea-dusty-bump a, how-it-works-the-big-idea-dusty-uhoh a, how-it-works-the-big-idea-dusty-done a |
| `freesound/159347/159347.mp3` | Vacuum Cleaner 3 - sucking short | https://freesound.org/people/Huminaatio/sounds/159347/ | Huminaatio | CC0 1.0 | 2026-12-05 | how-it-works-the-big-idea-dusty-gulp a, middleware-robot-3-motor a, middleware-robot-3-motor b, middleware-robot-3-motor c |
| `freesound/792441/792441.mp3` | Roomba Roborock S8 - H2n (omni) | https://freesound.org/people/Sadiquecat/sounds/792441/ | Sadiquecat | CC0 1.0 | 2026-12-05 |  |
| `freesound/273194/273194.mp3` | Vacuum cleaner sucking sound | https://freesound.org/people/Exacom/sounds/273194/ | Exacom | CC0 1.0 | 2026-12-05 |  |
| `freesound/525017/525017.mp3` | plug getting connected to wall socket | https://freesound.org/people/preyk/sounds/525017/ | preyk | CC0 1.0 | 2026-12-05 | deploying-hosts-plug a |
| `freesound/594300/594300.mp3` | Pulling Out the Plug from Electrical Socket | https://freesound.org/people/_MC5_/sounds/594300/ | _MC5_ | CC0 1.0 | 2026-12-05 | deploying-hosts-unplug a |
| `freesound/346635/346635.mp3` | gamepad video game controller.aif | https://freesound.org/people/frosthardr/sounds/346635/ | frosthardr | CC0 1.0 | 2026-12-05 | deploying-ready-drop a |
| `freesound/69493/69493.mp3` | DVD Cases.wav | https://freesound.org/people/Tigermave/sounds/69493/ | Tigermave | CC0 1.0 | 2026-12-05 | deploying-ready-case a |
Also used: `impact/impactWood_heavy_000, 002, 004.ogg` and `impact/impactMetal_light_001-003.ogg` (tooling-type-checking-shop-shield a), `impact/impactGlass_light_000, 001, 003.ogg` and `impact/impactWood_light_000-002.ogg` (tooling-type-checking-shop-potion a).

Also used: `impact/impactMetal_light_000-004.ogg` (Kenney, CC0) for router-pages-owl-post-set a and router-pages-owl-post-rattle a.

Also used, same recordings as listed above: `freesound/336011` (tooling-editor-setup-defense-cannon a), `freesound/394185` and `freesound/394179` (tooling-editor-setup-defense-darts a), `freesound/324538` (tooling-editor-setup-defense-pop a), `freesound/333421` (tooling-editor-setup-defense-cheer a).

Also used, same recordings as listed above: `freesound/249578` (deploying-ready-stick a), `freesound/383856` (deploying-ready-peel a), `freesound/392482` (deploying-ready-steps a).

Fetched for the Editor setup balloon defence (2026-12-05), Freesound previews, CC0 1.0: `freesound/418509/418509.mp3`, "single quack from a duck", https://freesound.org/people/Mikes-MultiMedia/sounds/418509/, Mikes-MultiMedia (tooling-editor-setup-defense-duck-glad a); `freesound/188375/188375.mp3`, "Duck_quack_2_Sweden.wav", https://freesound.org/people/calodas/sounds/188375/, calodas (tooling-editor-setup-defense-duck-cross a). Also used: `freesound/389634` (tooling-editor-setup-defense-duck-glad a).

Fetched for The payload freighter (2026-12-05), Freesound preview, CC0 1.0: `freesound/457475/457475.mp3`, "Open Mouth Chomp.wav", https://freesound.org/people/princessemilu/sounds/457475/, princessemilu (payload-ships-chomp a). Also used: `freesound/730041` (payload-ships-burn a), `freesound/403507` (payload-ships-ducks a), `kenney-impact-sounds` impactGlass_light 000, 002, 004 (payload-ships-ice a).

Used for the Resuming scratch card (2026-12-05), no new download, recordings listed above: `freesound/127979` Henaway (how-it-works-resuming-scratch-rub a), `freesound/776504` nicoproson (how-it-works-resuming-scratch-coins a, how-it-works-resuming-scratch-bag a), `freesound/560352` (how-it-works-resuming-scratch-notes a), `freesound/237047` j1987 (how-it-works-resuming-scratch-sock a, how-it-works-resuming-scratch-bag a). For the shell game (2026-12-05), Freesound preview, CC0 1.0: `freesound/380101/380101.mp3`, "Chuckles_man_grinning_sqeeek.wav", https://freesound.org/people/sqeeeek/sounds/380101/, sqeeeek (payload-secret-shells-chuckle a). Also used: `freesound/344415` (payload-secret-shells-gasp a), `kenney-casino-audio` card-shove 1 to 3 (payload-secret-shells-slide a).

Fetched for the Improve the docs rooftop run (2026-12-05), Freesound previews, CC0 1.0: `freesound/456038/456038.mp3`, "Footsteps of a runner on gravel", https://freesound.org/people/florianreichelt/sounds/456038/, florianreichelt (contributing-improve-the-docs-run-steps a); `freesound/504383/504383.mp3`, "Boots Gravel Feet Slide 1_5", https://freesound.org/people/Joao_Janz/sounds/504383/, Joao_Janz (contributing-improve-the-docs-run-jump a, contributing-improve-the-docs-run-duck a); `freesound/819656/819656.mp3`, "Human jumping down to gravel w/ impact", https://freesound.org/people/DeqstersLab/sounds/819656/, DeqstersLab (contributing-improve-the-docs-run-land a); `freesound/498434/498434.mp3`, "Trash can falling", https://freesound.org/people/Nestra/sounds/498434/, Nestra (contributing-improve-the-docs-run-bins a); `freesound/637534/637534.mp3`, "flap flag throw unfurl dramatically, or laundry sheet or blanket.flac", https://freesound.org/people/kyles/sounds/637534/, kyles (contributing-improve-the-docs-run-snag a). Also used: `freesound/82027` raubana (contributing-improve-the-docs-run-snag a), `freesound/393811`, `393814`, `394101` (contributing-improve-the-docs-run-drop a).

Used for the Diagnostics rooftop alley (2026-12-05), no new download, recordings listed above: `freesound/447925` Breviceps and `impact/footstep_concrete_000`, `002`, `003` (Kenney) (diagnostics-key-alley-dash a); `freesound/414260` tenkism (diagnostics-key-alley-wind a, diagnostics-key-alley-wind b); `freesound/275802` DavidJGurney, played backwards (diagnostics-key-alley-wind a).

Fetched for the Links skydiver, take 5 (2026-12-06), Freesound previews, CC0 1.0: `freesound/169913/169913.mp3`, "Skydive.wav", https://freesound.org/people/Mydo1/sounds/169913/, Mydo1 (links-navigate-r6-5-wind a); `freesound/403316/403316.mp3`, "A small propeller plane.wav", https://freesound.org/people/straget/sounds/403316/, straget (links-navigate-r6-5-plane a); `freesound/620310/620310.mp3`, "Parachute Opening 2 Options", https://freesound.org/people/2create/sounds/620310/, 2create (links-navigate-r6-5-canopy a); `freesound/511318/511318.mp3`, "Landing on grass", https://freesound.org/people/onehugeeye/sounds/511318/, onehugeeye (links-navigate-r6-5-grass a); `freesound/422969/422969.mp3`, "SFXJumpLandingGrass.wav", https://freesound.org/people/WakuWakuWakuWaku/sounds/422969/, WakuWakuWakuWaku (links-navigate-r6-5-grass a); `freesound/614064/614064.mp3`, "Bodyfall", https://freesound.org/people/magnuswaker/sounds/614064/, magnuswaker (links-navigate-r6-5-hay a); `freesound/776155/776155.mp3`, "SFX-Dry Grass,Hay,Movement", https://freesound.org/people/soundandmelodies/sounds/776155/, soundandmelodies (links-navigate-r6-5-hay a).

Fetched for the Links three sarcophagi, take 4 (2026-12-06), Freesound previews, CC0 1.0: `freesound/424169/424169.mp3`, "stone_sliding.wav", https://freesound.org/people/Rooms_Boxes/sounds/424169/, Rooms_Boxes (links-navigate-r6-4-grind a); `freesound/844329/844329.mp3`, "Stone Slab Door Grinding - Heavy Rock Scrape (Mono)", https://freesound.org/people/NahuelMartinez/sounds/844329/, NahuelMartinez (links-navigate-r6-4-grind a); `freesound/754438/754438.mp3`, "Zombie Groan 0", https://freesound.org/people/OwNathan/sounds/754438/, OwNathan (links-navigate-r6-4-groan a); `freesound/754441/754441.mp3`, "Zombie Groan 3", https://freesound.org/people/OwNathan/sounds/754441/, OwNathan (links-navigate-r6-4-groan a); `freesound/776102/776102.mp3`, "Coins Jingling Energetically", https://freesound.org/people/yuliana_yurukova/sounds/776102/, yuliana_yurukova (links-navigate-r6-4-gold a); `freesound/816771/816771.mp3`, "Run in sand 2 edit", https://freesound.org/people/Luisa_Sanchez/sounds/816771/, Luisa_Sanchez (links-navigate-r6-4-steps a); `freesound/565970/565970.mp3`, "Tearing fabric", https://freesound.org/people/melle_teich/sounds/565970/, melle_teich (links-navigate-r6-4-snag a). Also used, listed above: `freesound/513694` kasparsj (links-navigate-r6-4-thud a), `freesound/235487` ekfink (links-navigate-r6-4-jangle a).

Fetched for the API routes video referee (2026-12-06), Freesound previews, CC0 1.0: `freesound/816989/816989.mp3`, "soccer net", https://freesound.org/people/Luisa_Sanchez/sounds/816989/, Luisa_Sanchez (api-endpoint-r6-5-net a); `freesound/813410/813410.mp3`, "Soccer net", https://freesound.org/people/Luisa_Sanchez/sounds/813410/, Luisa_Sanchez (api-endpoint-r6-5-net a); `freesound/528799/528799.mp3`, "19 Football Crowd - Reaction To Goal.flac", https://freesound.org/people/D.jones/sounds/528799/, D.jones (api-endpoint-r6-5-yes a). Also used: `freesound/555042`, `446639`, `261267` (api-endpoint-r6-5-kick a), `freesound/538422` and `870630`, `870631` (api-endpoint-r6-5-no a).

Fetched for the API routes saloon bar, take 6 (2026-12-06), Freesound previews, CC0 1.0: `freesound/581138/581138.mp3`, "sliding glass on wood.wav", https://freesound.org/people/ostolob/sounds/581138/, ostolob (api-saloon-glass a); `freesound/505965/505965.mp3`, "Object Slide on table.wav", https://freesound.org/people/jedg/sounds/505965/, jedg (api-saloon-spool a). Also used, recordings listed above: `freesound/776504` nicoproson (api-saloon-press a), `freesound/517749` seanhealey (api-saloon-slide a, api-saloon-coin a), `freesound/445673` CrownieYT (api-saloon-catch a).

Fetched for the Links pit crew, take 2 (2026-12-06), Freesound previews, CC0 1.0: `freesound/181187/181187.mp3`, "F-1raceCar-IdleAndRaceStartDemo.wav", https://freesound.org/people/Ears68/sounds/181187/, Ears68 (links-early-r6-pit-in a, links-early-r6-pit-away a); `freesound/386327/386327.mp3`, "Impact wrench - Ingersoll Rand 5040t - Start against metal 1", https://freesound.org/people/ldezem/sounds/386327/, ldezem (links-early-r6-pit-guns a); `freesound/349398/349398.mp3`, "Air Impact Wrench", https://freesound.org/people/sevenbsb/sounds/349398/, sevenbsb (links-early-r6-pit-guns b).

Fetched for the Links roadie, take 4 (2026-12-06), Freesound previews, CC0 1.0: `freesound/631926/631926.mp3`, "Guitar string plucked at headstock", https://freesound.org/people/MathewHenry/sounds/631926/, MathewHenry (links-early-r6-4-tune a); `freesound/862543/862543.mp3`, "Distorted Guitar one-shot", https://freesound.org/people/BeaconStudio/sounds/862543/, BeaconStudio (links-early-r6-4-chord-cherry a); `freesound/416440/416440.mp3`, "5150Chug.wav", https://freesound.org/people/aceinet/sounds/416440/, aceinet (links-early-r6-4-chord-arrow a); `freesound/315706/315706.mp3`, "AcousticGuitar-C-Chord.wav", https://freesound.org/people/spitefuloctopus/sounds/315706/, spitefuloctopus (links-early-r6-4-chord-acoustic a); `freesound/557714/557714.mp3`, "Pretty F# Dorian guitar chord w/ chorus", https://freesound.org/people/skylarjulian/sounds/557714/, skylarjulian (links-early-r6-4-chord-jazz a); `freesound/320503/320503.mp3`, "Scream Guitar Feedback.wav", https://freesound.org/people/dmstudio/sounds/320503/, dmstudio (links-early-r6-4-feedback a); `freesound/161317/161317.mp3`, "Jungle Guitar Drum.flac", https://freesound.org/people/husky70/sounds/161317/, husky70 (links-early-r6-4-fumble a). Also used, listed above: `freesound/831458` Artistic_Dragonborn (links-early-r6-4-plop a).

Fetched for the Links food trucks, take 5 (2026-12-06), Freesound previews, CC0 1.0: `freesound/617980/617980.mp3`, "RollerShutter_IT.wav", https://freesound.org/people/uniuniversal/sounds/617980/, uniuniversal (links-early-r6-5-shutter-up a, links-early-r6-5-shutter-down a); `freesound/151240/151240.mp3`, "Yawn 1", https://freesound.org/people/OwlStorm/sounds/151240/, OwlStorm (links-early-r6-5-yawn a); `freesound/538413/538413.mp3`, "Male yawning.wav", https://freesound.org/people/BradHT/sounds/538413/, BradHT (links-early-r6-5-yawn a); `freesound/351406/351406.mp3`, "SHORT-SIZZLE-FRY-PAN.wav", https://freesound.org/people/newagesoup/sounds/351406/, newagesoup (links-early-r6-5-cook a); `freesound/209002/209002.mp3`, "Pots and Pans Clatter 1", https://freesound.org/people/OwlStorm/sounds/209002/, OwlStorm (links-early-r6-5-cook a); `freesound/348225/348225.mp3`, "Switch Light 05.wav", https://freesound.org/people/tbrook/sounds/348225/, tbrook (links-early-r6-5-lights a). Also used: `impact/impactPlate_light_000, 002, 003.ogg` (Kenney, CC0) (links-early-r6-5-plate a).

Fetched for the Links tailor's fitting, take 6 (2026-12-06), Freesound previews, CC0 1.0: `freesound/456772/456772.mp3`, "Sewing Pin Through Fabric.wav", https://freesound.org/people/WavJunction.com/sounds/456772/, WavJunction.com (links-differs-r6-tailor-pin a); `freesound/362335/362335.mp3`, "Ow.wav", https://freesound.org/people/balloonhead/sounds/362335/, balloonhead (links-differs-r6-tailor-yelp a); `freesound/743350/743350.mp3`, "Short Ouch", https://freesound.org/people/qubodup/sounds/743350/, qubodup (links-differs-r6-tailor-yelp a); `freesound/823246/823246.mp3`, "Short male scream", https://freesound.org/people/ihitokage/sounds/823246/, ihitokage (links-differs-r6-tailor-yelp a). Reused, no new download: j1987's `237047` cloth grab (links-differs-r6-tailor-swatch a).

Used again for the Links fish tank, take 4 (2026-12-06), no new downloads; each source is credited above: `freesound/660866` and `freesound/321490` (links-differs-r6-4-pinch a), `freesound/831458` and `freesound/507006` (links-differs-r6-4-gulp a), `freesound/386429` and `freesound/272376` (links-differs-r6-4-decor a).

Fetched for the Links barber's chair, take 3 (2026-12-06), Freesound preview, CC0 1.0: `freesound/825812/825812.mp3`, "Shaving Brush", https://freesound.org/people/decadylan/sounds/825812/, decadylan (links-differs-r6-barber-lather a). Used again, credited above: `freesound/390169` (links-differs-r6-barber-snip a), `freesound/404922` (links-differs-r6-barber-mug a).

Fetched for the Links trapeze, take 3 of "The next page is usually there before the click" (2026-12-06), Freesound previews, CC0 1.0: `freesound/424927/424927.mp3`, "Drum Roll, Please!", https://freesound.org/people/HoBoTrails/sounds/424927/, HoBoTrails (links-early-r6-3-roll a); `freesound/552026/552026.mp3`, "Metal creaking", https://freesound.org/people/Patrick_Corra/sounds/552026/, Patrick_Corra (links-early-r6-3-swing a, b); `freesound/875462/875462.mp3`, "Whooshes", https://freesound.org/people/IENBA/sounds/875462/, IENBA (links-early-r6-3-swing a, b). Used again, credited above: `freesound/481106` (links-early-r6-3-leap a, links-early-r6-3-land a), `freesound/393811`, `freesound/393814` and `freesound/394101` (links-early-r6-3-leap a), `freesound/445673` (links-early-r6-3-catch a), `freesound/614383` (links-early-r6-3-crash a), `freesound/347034` (links-early-r6-3-land a).

Fetched for the Links caddie, take 6 of "The next page is usually there before the click" (2026-12-06), Freesound previews, CC0 1.0: `freesound/408261/408261.mp3`, "removing golf club from bag.wav", https://freesound.org/people/170129/sounds/408261/, 170129 (links-early-r6-6-draw a); `freesound/540142/540142.mp3`, "Golf Swing Swoosh.wav", https://freesound.org/people/aidansamuel/sounds/540142/, aidansamuel (links-early-r6-6-swing a); `freesound/618282/618282.mp3`, "drive_14.wav", https://freesound.org/people/yukon456/sounds/618282/, yukon456 (links-early-r6-6-driver a); `freesound/618276/618276.mp3`, "chip_9.wav", https://freesound.org/people/yukon456/sounds/618276/, yukon456 (links-early-r6-6-iron a); `freesound/521706/521706.mp3`, "Rubber chicken", https://freesound.org/people/mixmasterdylan/sounds/521706/, mixmasterdylan (links-early-r6-6-chicken a). Used again, credited above: `freesound/119451` lmbubec (links-early-r6-6-putter a); Kenney `impact/impactSoft_medium_000` to `002` (links-early-r6-6-land a).

Fetched for the Pages ant farm, take 6 of "Add a page by adding a file" (2026-12-06), Freesound preview, CC0 1.0: `freesound/371031/371031.mp3`, "Kiss on cheek.wav", https://freesound.org/people/theshuggie/sounds/371031/, theshuggie (pages-files-r6-6-kiss a). Used again, credited above: 628400 melle_teich (pages-files-r6-6-walk a, pages-files-r6-6-dance a), 849840 JeffPearson and 353907 dr19 and 467301 XfiXy8 (pages-files-r6-6-dig a), 467301 XfiXy8 (pages-files-r6-6-cave a), 683788 Elements-Library (pages-files-r6-6-stuck a), 594226 CaptainYulef (pages-files-r6-6-tap a), 334210 WasabiWielder (pages-files-r6-6-munch a).

Fetched for the API routes headstone, take 3 of "A form can post straight to an endpoint" (2026-12-06), Freesound preview, CC0 1.0: `freesound/718918/718918.mp3`, "Stone or Brick Chisel Writing", https://freesound.org/people/black_trillium/sounds/718918/, black_trillium (api-headstone-chisel a). Used again, credited above: 464302 eyesonlegs (api-headstone-slip a).

Reused for the API routes shirt printer, take 4 of "A form can post straight to an endpoint" (2026-12-06), no new download: lolamadeus's `161217` heat press (api-form-r6-4-slam a, api-form-r6-4-open a), Ekrcoaster's `666290` steam on a hot surface (api-form-r6-4-hiss a).

Reused for the API routes tooth fairy, take 5 of "A form can post straight to an endpoint" (2026-12-06), no new download, recordings listed above: `freesound/34174` Dalibor (api-form-r6-5-pick a), `freesound/237047` j1987 (api-form-r6-5-pillow a), `freesound/118617` krb21 (api-form-r6-5-slip a), `freesound/806465` rosshutton (api-form-r6-5-birds a).

Reused for the API routes one-armed bandit, take 3 of "A form can post straight to an endpoint, forms you press" (2026-12-06), no new download, recordings listed above: `freesound/173007` ninebilly (api-form-r6b-3-pull a), `freesound/499767` felix.blume (api-form-r6b-3-whirr a, api-form-r6b-3-pour a, api-form-r6b-3-flood a), `freesound/94127` BMacZero (api-form-r6b-3-back a), `freesound/384700` bassmosphere (api-form-r6b-3-trickle a), `freesound/180737` mohomran (api-form-r6b-3-bell a); Kenney casino `chips-collide-1, 2, 4` (api-form-r6b-3-chip a) and impact `impactMetal_light_000` to `002` (api-form-r6b-3-stop a), CC0.

## Freesound, added for the API routes mad scientist's lab, take 2 of "A form can post straight to an endpoint, forms you press"

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/797930/797930.mp3` | Brass_Switches_and_Levers_Steampunk/Dieslpunk | https://freesound.org/people/SoundsofTheMachine/sounds/797930/ | SoundsofTheMachine | CC0 1.0 | 2026-12-06 | api-form-r6b-2-switch-on a, api-form-r6b-2-switch-off a |
| `freesound/512471/512471.mp3` | Electric zap.wav | https://freesound.org/people/michael_grinnell/sounds/512471/ | michael_grinnell | CC0 1.0 | 2026-12-06 | api-form-r6b-2-switch-on a |
| `freesound/131599/131599.mp3` | Kill Switch (Large Breaker Switch) .WAV | https://freesound.org/people/EchoCinematics/sounds/131599/ | EchoCinematics | CC0 1.0 | 2026-12-06 | api-form-r6b-2-lever a |
| `freesound/870770/870770.mp3` | Electrical Relays, Very Large, Close and Open | https://freesound.org/people/CHallSmith/sounds/870770/ | CHallSmith | CC0 1.0 | 2026-12-06 | api-form-r6b-2-dip a |
| `freesound/468155/468155.mp3` | 138_SabanaBata2.wav | https://freesound.org/people/juliantoquica/sounds/468155/ | juliantoquica | CC0 1.0 | 2026-12-06 | api-form-r6b-2-sheet a |

Reused for the same take, recordings listed above: `freesound/853286` el_boss (api-form-r6b-2-dip a), `freesound/468156` juliantoquica (api-form-r6b-2-sheet a), `freesound/475094` Josh74000MC (api-form-r6b-2-alive a), `freesound/874643` loganzsound (api-form-r6b-2-glitter a).
Also used: `freesound/157541/157541.mp3` (pages-catchall-r6-1-pop a), `impact/impactWood_light_000-004.ogg` (pages-catchall-r6-1-set a, pages-catchall-r6-1-land a), `impact/impactWood_medium_000-002.ogg` (pages-catchall-r6-1-shut a), `impact/footstep_wood_000, 001, 003.ogg` (pages-catchall-r6-1-rock a).
Reused for the Pages archaeology dig, take 4 of "One file for addresses of any length" (2026-12-07), no new download, recordings listed above: `freesound/849840` JeffPearson and `freesound/353907` dr19 (pages-catchall-r6-4-spade a), `freesound/467301` XfiXy8 and `freesound/340307` The_Sean_ (pages-catchall-r6-4-fill a); Kenney impact `impactMetal_light_000, 002, 004` and `impactMining_000, 003, 004` (pages-catchall-r6-4-clang a), `footstep_wood_000, 002, 004` (pages-catchall-r6-4-rung a), CC0.

Fetched for the Pages catch-all pelican, take 3 (2026-12-07), Freesound preview, CC0 1.0: `freesound/743360/743360.mp3`, "Strong Double Cough", https://freesound.org/people/qubodup/sounds/743360/, qubodup (pages-catchall-r6-3-cough a). Also used, listed above: `freesound/457475` and `368711` (pages-catchall-r6-3-catch a), `637530` (pages-catchall-r6-3-fish a), `719628` (pages-catchall-r6-3-boot a), `817568` (pages-catchall-r6-3-crab a), `180737` (pages-catchall-r6-3-clock a), `737233` (pages-catchall-r6-3-splash a).

Reused for the Middleware cat flap, take 2 of "A sign-in check in one place" (2026-12-07), no new download, recordings listed above, CC0 1.0: `freesound/365503` Caitlin_100 (middleware-gate-r6-2-push a, middleware-gate-r6-2-clack a), `freesound/668825` MBPL (middleware-gate-r6-2-trill a), `freesound/412017` skymary and `freesound/436540` Mafon2 (middleware-gate-r6-2-mrrow a).

Fetched for the Middleware vampire, take 1 of "A sign-in check in one place" (2026-12-07), Freesound previews, CC0 1.0: `freesound/711122/711122.mp3`, "Large Wings / Superhero Cape Foley", https://freesound.org/people/Cultureshock007/sounds/711122/, Cultureshock007 (middleware-gate-r6-1-fly a); `freesound/320912/320912.mp3`, "Squeak Finger on Glass.wav", https://freesound.org/people/mickdow/sounds/320912/, mickdow (middleware-gate-r6-1-squeak a). Used again, credited above: `freesound/244425` Aiyumi (middleware-gate-r6-1-creak a), `freesound/873140` loganzsound (middleware-gate-r6-1-shut a); Kenney impact `impactGlass_medium_000, 002, 004` and `impactSoft_heavy_000` to `002` (middleware-gate-r6-1-bonk a).

Reused for the Middleware secret bookcase, take 4 of "A sign-in check in one place" (2026-12-07), no new download: Mihacappy's `828131` lever (middleware-gate-r6-4-pull a), qubodup's `862315` closing book (middleware-gate-r6-4-push a), Aiyumi's `244425` creaking door (middleware-gate-r6-4-open a), craigsmith's `481106` hollow wood thumps (middleware-gate-r6-4-shut a, middleware-gate-r6-4-bonk a).

Fetched for the Middleware dojo gate, take 3 of "A sign-in check in one place" (2026-12-07), Freesound previews, CC0 1.0: `freesound/496188/496188.mp3`, "Whoosh (Clothing Drag)", https://freesound.org/people/JonasTisell/sounds/496188/, JonasTisell (middleware-gate-r6-3-throw a); `freesound/321810/321810.mp3`, "Blocking Arm With Hand", https://freesound.org/people/mmasonghi/sounds/321810/, mmasonghi (middleware-gate-r6-3-block a); `freesound/491278/491278.mp3`, "Taiko Drumloop 002 [With Ending] (120)", https://freesound.org/people/Xinematix/sounds/491278/, Xinematix (middleware-gate-r6-3-drum a). Kenney `impact/footstep_wood_000` to `002` (middleware-gate-r6-3-step a).

Reused for the Middleware pool turnstile, take 6 of "A sign-in check in one place" (2026-12-07), no new download: Kenney card slide and card shove (middleware-gate-r6-6-swipe a, -spit a), Kenney soft and light metal impacts (-bonk a, -thump a), Nomadyag's `193058` ratchet (-turn a), LamaMakesMusic's `403507` rubber squeezes for the armbands (-bonk a), paulprit's `507091` splash (-cannonball a), qubodup's `737233` small splash (-splash a), dslrguide's `321490` tiny splash (-plop a). The reader's beep and buzz are synthesised tones.

Reused for the Middleware speakeasy door, take 5 of "A sign-in check in one place" (2026-12-07), no new download: rundog's `623079` knock on wood (middleware-gate-r6-5-knock a), kyles's `362052` safe deposit box door slide and clunks (middleware-gate-r6-5-slide a, -slam a), Aiyumi's `244425` creaking door (middleware-gate-r6-5-creak a), loganzsound's `873140` wooden door closing (middleware-gate-r6-5-shut a), Sadiquecat's `794459`, `794463` and `794433` upright piano notes (middleware-gate-r6-5-piano a), Kenney concrete and wood footsteps `footstep_concrete_000-002`, `footstep_wood_000-002` (middleware-gate-r6-5-pavement a, -floor a), Kenney casino `chips-stack-1-3` (middleware-gate-r6-5-chips a), Kenney `impactGlass_light_000-002` (middleware-gate-r6-5-glass a).

Fetched for the Middleware souvenir shop, take 2 of "What middleware finds, every page can read" (2026-12-07), Freesound previews, CC0 1.0: `freesound/152778/152778.mp3`, "SeaShell_04.wav", https://freesound.org/people/agoniasboy/sounds/152778/, agoniasboy (middleware-locals-r6-2-shells a); `freesound/870038/870038.mp3`, "Pouring pieces into a box", https://freesound.org/people/xkeril/sounds/870038/, xkeril (middleware-locals-r6-2-buttons a); `freesound/188226/188226.mp3`, "Bottle Caps.wav", https://freesound.org/people/MikeRat/sounds/188226/, MikeRat (middleware-locals-r6-2-caps a). Also used, recordings listed above: vintage2005's bag drop (api2-shop-bag a), the pencil line (lists-lineup-arrow b), Splashdust's `84322` card flip (concepts-events-gift-tag a) and Valenspire's `699314` paper flick (concepts-events-gift-tag b).

Reused for the Middleware curry house, take 3 of "What middleware finds, every page can read" (2026-12-07), no new download: Mikes-MultiMedia's `368711` swallow (middleware-locals-r6-3-sip a), Kenney light metal and light plate impacts (-clink a, -bowl a), Qvantor's `879808` service bell (-bell a), Ekrcoaster's `666290` water steaming on a hot surface (-steam a), kyles's `637533` flame burst (-flame a), Dvideoguy's `207781` pouring liquid and the_semen_incident's `155660` cigarette put out (-douse a).

Fetched for the Middleware muddy boots, take 4 of "What middleware finds, every page can read" (2026-12-07), Freesound previews, CC0 1.0: `freesound/71210/71210.mp3`, "16 Wiping feet on mat.wav", https://freesound.org/people/adegenerate/sounds/71210/, adegenerate (middleware-locals-r6-4-scrub a); `freesound/840086/840086.mp3`, "Mud Footsteps", https://freesound.org/people/Ultra-Edward/sounds/840086/, Ultra-Edward (middleware-locals-r6-4-mud a); `freesound/539175/539175.mp3`, "footsteps in wet coarse sand.wav", https://freesound.org/people/bruno.auzet/sounds/539175/, bruno.auzet (middleware-locals-r6-4-sand a); `freesound/118965/118965.mp3`, "Dog Sniffing.wav", https://freesound.org/people/esperri/sounds/118965/, esperri (middleware-locals-r6-4-sniff a); `freesound/381790/381790.mp3`, "Sizzling Water.wav", https://freesound.org/people/BoredtoInsanity/sounds/381790/, BoredtoInsanity (middleware-locals-r6-4-melt a). Reused, no new download: Kenney impact sounds footstep_snow_000, _001, _003 (middleware-locals-r6-4-snow a), and api2-shop-boots a for the pair set down on the mat.

Fetched for the Middleware bird-ringing station, take 5 of "What middleware finds, every page can read" (2026-12-07), Freesound previews, CC0 1.0: `freesound/734533/734533.mp3`, "Wren song close", https://freesound.org/people/Sacha.Julien/sounds/734533/, Sacha.Julien (middleware-locals-r6-5-wren a); `freesound/725201/725201.mp3`, "Robin", https://freesound.org/people/Sacha.Julien/sounds/725201/, Sacha.Julien (middleware-locals-r6-5-robin a); `freesound/849566/849566.mp3`, "Great Tit", https://freesound.org/people/GirlWithSoundRecorder/sounds/849566/, GirlWithSoundRecorder (middleware-locals-r6-5-tit a). Reused, no new download: TurboFool's `561009` and _stubb's `389634` and `389633` wing flaps (middleware-locals-r6-5-wings a); data2-susan-pencil a for the record card and concepts-async-corridor-hourglass a for the loupe in its wooden block.

Fetched for the Middleware plan robot, take 6 of "What middleware finds, every page can read" (2026-12-07), Freesound previews, CC0 1.0: `freesound/677853/677853.mp3`, "Coin Flip Ping", https://freesound.org/people/el_boss/sounds/677853/, el_boss (middleware-locals-r6-6-flip a); `freesound/321937/321937.mp3`, "Two Kazoo Fanfare.wav", https://freesound.org/people/pel2na/sounds/321937/, pel2na (middleware-locals-r6-6-kazoo a); `freesound/855457/855457.mp3`, "Real Trumpet Fanfare 1", https://freesound.org/people/qubodup/sounds/855457/, qubodup (middleware-locals-r6-6-fanfare a); `freesound/67177/67177.mp3`, "unroll and rip toilet paper.wav", https://freesound.org/people/jrssandoval/sounds/67177/, jrssandoval (middleware-locals-r6-6-unroll a); `freesound/637869/637869.mp3`, "telescope small handheld extend and retract.flac", https://freesound.org/people/kyles/sounds/637869/, kyles (middleware-locals-r6-6-extend a). Reused, credited above: krokoi63's `415518` brush strokes (middleware-locals-r6-6-scratch a, -sweep a); synthesised tones only for the robot's reading chirp (middleware-locals-r6-6-bip a); existing events api-form-r6-5-slip a, build-shared-orbit-legs a, api3-tree-drop a, build-components-children3-gallery-hang a.

Used for the lamp-headed robot, take 4 of "A home-made robot that does things" (2026-12-07), nothing new fetched: xkeril's `freesound/870038/870038.mp3`, "Pouring pieces into a box", listed above, cut to single pieces (middleware-robot-4-button a).

Fetched for the kettle robot, take 5 of "A home-made robot that does things" (2026-12-07), Freesound previews, CC0 1.0, licence checked on each sound's page:

| File | Title | Page | Author | Licence | Fetched | Used for |
|---|---|---|---|---|---|---|
| `freesound/487810/487810.mp3` | Paint Brush 1 | https://freesound.org/people/BenDrain/sounds/487810/ | BenDrain | CC0 1.0 | 2026-12-07 | middleware-robot-5-brush a |
| `freesound/628982/628982.mp3` | Kettle_Whistling.wav | https://freesound.org/people/KaleidacousticsAudio/sounds/628982/ | KaleidacousticsAudio | CC0 1.0 | 2026-12-07 | middleware-robot-5-whistle a |
| `freesound/264475/264475.mp3` | Kettle Whistle 01 | https://freesound.org/people/aglinder/sounds/264475/ | aglinder | CC0 1.0 | 2026-12-07 | middleware-robot-5-crack a |
| `freesound/770445/770445.mp3` | Whistling kettle | https://freesound.org/people/SpinOpel/sounds/770445/ | SpinOpel | CC0 1.0 | 2026-12-07 | middleware-robot-5-scream a |

Also used for the Pages layer cake, take 1 of "Slice the address" (2026-12-08), no new downloads; each source is credited above: `impact/impactSoft_medium_000-002.ogg` and `impact/impactWood_light_000-002.ogg` (pages-slice-1-chop a), `impact/impactPlate_light_001, 002, 004.ogg` (pages-slice-1-plate a), `freesound/334210/334210.mp3` (pages-slice-1-munch a), `freesound/831458/831458.mp3` (pages-slice-1-plop a).

## Freesound, added for the Pages log and saw, take 6 of "Slice the address" (2026-12-08)

| File | Title | Page | Author | Licence | Fetched | Used |
|---|---|---|---|---|---|---|
| `freesound/760611/760611.mp3` | Hand saw | https://freesound.org/people/SoundsLikeYukon/sounds/760611/ | SoundsLikeYukon | CC0 1.0 | 2026-12-08 | pages-slice-6-saw a |

Also used for the log and saw, each source credited above: `impact/impactWood_heavy_000, 001, 002, 004.ogg` (pages-slice-6-land a, pages-slice-6-lay a), `impact/impactWood_medium_003, 004.ogg` (pages-slice-6-lay a), `impact/impactWood_light_000, 002, 004.ogg` (pages-slice-6-lift a), `freesound/637533/637533.mp3` and `freesound/588401/588401.mp3` (pages-slice-6-burn a).

Fetched for the baguette, take 3 of "slice the address" (2026-12-08), Freesound preview, CC0 1.0:

| File | Title | Page | Author | Licence | Fetched | Used |
|---|---|---|---|---|---|---|
| `freesound/487030/487030.mp3` | Bread Knife Cutting Sourdough Bread | https://freesound.org/people/RobertWedderburn/sounds/487030/ | RobertWedderburn | CC0 1.0 | 2026-12-08 | pages-slice-3-saw a |

Also used for the baguette, each source credited above: `impact/impactSoft_medium_001, 003, 004.ogg` and `impact/impactWood_light_001, 002, 003.ogg` (pages-slice-3-land a); reused events `links2-navigate-cookie-snap` a (crisp bread breaking, the crust giving way), `api-saloon-spool` a (the wooden peel sliding), `concepts-state-beanshop-bag` a (the paper bag held up), `api2-shop-bag` a (the slice landing in the bag).

Also used for the Pages chocolate bar, take 5 of "Slice the address" (2026-12-08), no new downloads; each source is credited above: `freesound/660866/660866.mp3` (pages-slice-5-snap a), `freesound/334210/334210.mp3` (pages-slice-5-bite a), `freesound/860166/860166.mp3` (pages-slice-5-foil a).

Fetched for the Pages sushi roll, take 2 of "Slice the address" (2026-12-08), Freesound HQ previews:

| File | Title | Source | Author | Licence | Fetched | Used |
|---|---|---|---|---|---|---|
| `freesound/634119/634119.mp3` | Cutting a Carrot | https://freesound.org/people/Erbsland-Music/sounds/634119/ | Erbsland-Music | CC0 1.0 | 2026-12-08 | pages-slice-2-chop a |
| `freesound/345003/345003.mp3` | chopsticks.wav | https://freesound.org/people/DJSnowgoat/sounds/345003/ | DJSnowgoat | CC0 1.0 | 2026-12-08 | pages-slice-2-grip a |
| `freesound/577779/577779.mp3` | cutting board chops scrapes.flac | https://freesound.org/people/TRP/sounds/577779/ | TRP | CC0 1.0 | 2026-12-08 | pages-slice-2-roll a |
| `freesound/444023/444023.mp3` | knife-chop.mp3 | https://freesound.org/people/jstan904/sounds/444023/ | jstan904 | CC0 1.0 | 2026-12-08 |  |

Used for the icicle and the snowman, take 5 of "Chop off the end of the address" (2026-12-09), no new download, each source credited above: `freesound/378059/378059.mp3` (bajko), `impact/footstep_snow_000, 002, 004.ogg` and `impact/impactGlass_light_000 to 004.ogg` (pages-chop-5-bury a); reused events `shared-r4b-hop-ice` a (the ice cracking off), `shared-towers-snow-hit` a (the tip landing on his hat), `payload-ships-ice` a (the ice nose setting), `router-data-cleaver-frost` a (each block of ice growing back), `shared-towers-snow-pat` a (the snowman built again).

Used for the kite string, take 4 of "Chop off the end of the address" (2026-12-09), no new download, each source credited above: reused events `shared-god-hands-snip` a (the scissors snipping the cord, megashroom 390169), `links-inplace2-balloon-pennant` a (the cut-off tags and the kite catching the wind as they sail off), `router-pages-many3-stance` b (the spare kite unfurling and snapping taut as it goes up).

Reused for the Pages chop take 1 (the man on the branch, 2026-12-09), no new download: balloonhead's `362335` "Ow.wav" and qubodup's `743350` "Short Ouch", both CC0 1.0 (pages-chop-1-ouch a).

Homepage zipper recordings downloaded from Freesound on 2026-12-13 under CC0 1.0.

| Source file | Recording | Author | Take |
| --- | --- | --- | --- |
| `freesound/862430/862430.mp3` | [Zipper opening](https://freesound.org/people/MkHonorable/sounds/862430/) | MkHonorable | home-bugs-zip a |
| `freesound/188044/188044.mp3` | [Zipper](https://freesound.org/people/AntumDeluge/sounds/188044/) | AntumDeluge | home-bugs-zip b |
| `freesound/212180/212180.mp3` | [Bag Zipper](https://freesound.org/people/OwlStorm/sounds/212180/) | Ashe Kirk (OwlStorm) | home-bugs-zip c |
| `freesound/853605/853605.mp3` | [Jacket Zipper](https://freesound.org/people/justamudkip/sounds/853605/) | justamudkip | home-bugs-zip d |

Additional homepage recordings downloaded from Freesound on 2026-12-13 under CC0 1.0.

| Source file | Recording | Author | Take |
| --- | --- | --- | --- |
| `freesound/676371/676371.mp3` | [Smith_Squeezing_ketchup.WAV](https://freesound.org/people/gmsmith1918/sounds/676371/) | gmsmith1918 | home-fries-squeeze a |
| `freesound/533350/533350.mp3` | [Roller Shade various.wav](https://freesound.org/people/twinpix/sounds/533350/) | twinpix | home-room-blind a |
| `freesound/441857/441857.mp3` | [B_1 pool ball falling.wav](https://freesound.org/people/Yarmonics/sounds/441857/) | Stuart Bowditch, Yarmonics | home-pool-pocket a, d |
| `freesound/763601/763601.mp3` | [Pool Ball Sinking](https://freesound.org/people/ChloePieterse/sounds/763601/) | ChloePieterse | home-pool-pocket b |
| `freesound/365525/365525.mp3` | [Potting snooker balls.mp3](https://freesound.org/people/Caitlin_100/sounds/365525/) | Caitlin_100 | home-pool-pocket c |
| `freesound/675330/675330.mp3` | [S02-22 Billiards cue stick hits ball.wav](https://freesound.org/people/craigsmith/sounds/675330/) | craigsmith | home-pool-strike a |
| `freesound/42365/42365.mp3` | [pool-ball-strike.wav](https://freesound.org/people/mccarthy@bedmas.com/sounds/42365/) | mccarthy@bedmas.com | home-pool-contact a |
| `freesound/390169/390169.mp3` | [Scissors Snipping in Air](https://freesound.org/people/megashroom/sounds/390169/) | megashroom | home-receipt-cut a |
| `freesound/413838/413838.mp3` | [Thermal Receipt Print & Cut](https://freesound.org/people/twisterad3/sounds/413838/) | twisterad3 | home-receipt-feed a |
| `freesound/482636/482636.mp3` | [Wood Scrape 1_3](https://freesound.org/people/Joao_Janz/sounds/482636/) | Joao_Janz | home-pool-draw a |
| `freesound/722675/722675.mp3` | [Fabric - Clothes Rustling - Ren](https://freesound.org/people/renrenrenrenren/sounds/722675/) | renrenrenrenren | home-pool-draw a |

### Coffee Run (2026-12-13)

The site's audio tools generate the arcade tones in `home-flight-point` and `home-flight-lost`. The bird uses four CC0 1.0 recordings already listed above.

| Recording | Author | Used in |
| --- | --- | --- |
| [Wing Flap 1.wav](https://freesound.org/people/_stubb/sounds/389634/) | _stubb | home-flight-flap a, d |
| [Wing Flap 2.wav](https://freesound.org/people/_stubb/sounds/389633/) | _stubb | home-flight-flap a, b and home-flight-lost a |
| [Light Wing Flap](https://freesound.org/people/TurboFool/sounds/561009/) | TurboFool | home-flight-flap c, d |
| [Wren song close](https://freesound.org/people/Sacha.Julien/sounds/734533/) | Sacha.Julien | home-flight-chirp a |

### Freesound, added for the Reading a .tsui file dance mat (2026-12-25)

The dance mat's other drums (581461, 581469, 581471, 581473) and Steady hand's recordings (724414, 35032, 442772, Kenney's light metal impacts) are already listed above.

| File | Title | Page | Author | Licence | Fetched | Used in |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/581472/581472.mp3` | Fractanimal_Acoustic_Drum_Kit_Cymbal_Ride_Crash.wav | https://freesound.org/people/johnnydekk/sounds/581472/ | johnnydekk | CC0 1.0 | 2026-12-25 | reading-tsui-steps-6-crash a |

Reused for the squeeze toy and the marble run on Reading a .tsui file (2026-12-25), nothing new fetched, recordings listed above: LamaMakesMusic's `freesound/403507` (reading-tsui-value-3-squeeze a, reading-tsui-value-3-refill a), KaleidacousticsAudio's `freesound/628994` (reading-tsui-steps-3-land a, -knock a) and `freesound/629001` (-roll a, -roll b), Dvideoguy's `freesound/207781` (-pour a), BenDrain's `freesound/487810` (-brush a), Artistic_Dragonborn's `freesound/831458` (-hat a), Anthousai's `freesound/448334` (-bowl a), Joao_Janz's `freesound/482636` (-pin a), Kenney light wood impacts (-pin-home a).

## Freesound, added for the amp and the airport scanner on Reading a .tsui file

| File | Title | Source | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/49281/49281.mp3` | g-sharp-powerchord.WAV | https://freesound.org/people/stomachache/sounds/49281/ | stomachache | CC0 1.0 | 2026-12-25 | reading-tsui-value-4-chord a |
| `freesound/454082/454082.mp3` | metal rollers conveyor belt with no belt to bring boxes to store basement normal and slow prickly gritty movement.flac | https://freesound.org/people/kyles/sounds/454082/ | kyles | CC0 1.0 | 2026-12-25 | reading-tsui-steps-4-belt a |

Reused for the amp, nothing new fetched: squidge316's `freesound/404922` (reading-tsui-value-4-cup a).

## Freesound, added for the foil pack and the mask on Reading a .tsui file

| File | Title | Source | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/835829/835829.mp3` | ripping-off-aluminium-foil | https://freesound.org/people/BogumilaMerc/sounds/835829/ | BogumilaMerc | CC0 1.0 | 2026-12-25 | reading-tsui-value-1-rip a |
| `freesound/431219/431219.mp3` | sound aluminum foil unroll tear wrap put down - homemade.wav | https://freesound.org/people/buzzatsea/sounds/431219/ | buzzatsea | CC0 1.0 | 2026-12-25 | reading-tsui-value-1-land a |
| `freesound/731645/731645.mp3` | Rubber Stretch sound effect | https://freesound.org/people/Megashot12/sounds/731645/ | Megashot12 | CC0 1.0 | 2026-12-25 | reading-tsui-steps-1-stretch a |
| `freesound/755343/755343.mp3` | putting on latex glove manipulated | https://freesound.org/people/wgwgsa/sounds/755343/ | wgwgsa | CC0 1.0 | 2026-12-25 | reading-tsui-steps-1-slap a |

Reused, nothing new fetched: Qvantor's `freesound/882279` (reading-tsui-steps-1-snap a) and Kenney's `impactWood_heavy_000` to `002` (reading-tsui-steps-1-sit a).

### Freesound, added for the Reading a .tsui file capybara and fruit robot (2026-12-25)

| File | Title | Page | Author | Licence | Fetched | Used in |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/450806/450806.mp3` | eyeglasses remove take off or put on plastic various all you ever need.wav | https://freesound.org/people/kyles/sounds/450806/ | kyles | CC0 1.0 | 2026-12-25 | reading-tsui-value-2-lift a, reading-tsui-value-2-on a, reading-tsui-value-2-peg a |
| `freesound/679118/679118.mp3` | glasses on.wav | https://freesound.org/people/JHazen/sounds/679118/ | JHazen | CC0 1.0 | 2026-12-25 | reading-tsui-value-2-on a |
| `freesound/398757/398757.mp3` | apple - bite & chew.wav | https://freesound.org/people/Anthousai/sounds/398757/ | Anthousai | CC0 1.0 | 2026-12-25 | reading-tsui-steps-2-chew a |
| `freesound/655357/655357.mp3` | Someone biting into an apple and then chewing it OWI.wav | https://freesound.org/people/jadevelloza/sounds/655357/ | jadevelloza | CC0 1.0 | 2026-12-25 | reading-tsui-steps-2-chew a |
| `freesound/531755/531755.mp3` | Gulp - Hard Swallow | https://freesound.org/people/magnuswaker/sounds/531755/ | magnuswaker | CC0 1.0 | 2026-12-25 | reading-tsui-steps-2-gulp a |
| `freesound/829847/829847.mp3` | Swallow Gulp Sound | https://freesound.org/people/haus.the.child/sounds/829847/ | haus.the.child | CC0 1.0 | 2026-12-25 | reading-tsui-steps-2-gulp a |
| `freesound/415657/415657.mp3` | gulp.wav | https://freesound.org/people/relachi/sounds/415657/ | relachi | CC0 1.0 | 2026-12-25 | reading-tsui-steps-2-gulp a |
| `freesound/546605/546605.mp3` | Label Printer - Printing a Label | https://freesound.org/people/Philip_Berger/sounds/546605/ | Philip_Berger | CC0 1.0 | 2026-12-25 | reading-tsui-steps-2-spell a |

Reused, listed above: gpag1's `freesound/520514` (reading-tsui-steps-2-hand a), Kenney's light wood impacts (reading-tsui-value-2-peg a, reading-tsui-steps-2-land a) and medium soft impacts (reading-tsui-steps-2-land a).

| File | Title | Page | Author | Licence | Fetched | Used in |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/329557/329557.mp3` | FXLM cups dishes kitchen close rattling shaking tinkling earthquake vari M.wav | https://freesound.org/people/LudwigMueller/sounds/329557/ | LudwigMueller | CC0 1.0 | 2026-12-25 | reading-tsui-value-5-yank a |
| `freesound/181918/181918.mp3` | Jelly Wobbling on Plate 2.wav | https://freesound.org/people/lolamadeus/sounds/181918/ | lolamadeus | CC0 1.0 | 2026-12-25 | reading-tsui-value-5-set a |
| `freesound/543575/543575.mp3` | puttingdownaglass.wav | https://freesound.org/people/BiancaDrey/sounds/543575/ | BiancaDrey | CC0 1.0 | 2026-12-25 | reading-tsui-value-5-set a |
| `freesound/389642/389642.mp3` | Human_Male_Crazy Mumbles_1.wav | https://freesound.org/people/SilentStrikeZ/sounds/389642/ | SilentStrikeZ | CC0 1.0 | 2026-12-25 | reading-tsui-steps-5-hmm a, reading-tsui-steps-5-mutter a, reading-tsui-steps-5-grunt a |

Reused for the tablecloth and the talking hat, each listed above: zembacraftworks's `freesound/428336` and `freesound/428337` (reading-tsui-value-5-yank a), renrenrenrenren's `freesound/722675` (reading-tsui-value-5-slide a), Nox_Sound's `freesound/495390` (reading-tsui-value-5-slip a, -lay a), Anthousai's `freesound/447699`, nebulasnails's `freesound/495117` and `freesound/495118`, anna_bliss's `freesound/810043` (reading-tsui-value-5-crash a), and Kenney's light wood, light plate, soft and carpet recordings (reading-tsui-value-5-crash a, -set a, reading-tsui-steps-5-land a, -feet a, -stool a).

Reused for the capybara's crank on Reading a .tsui file (2026-12-25), nothing new fetched, recordings listed above: monotraum's `freesound/376195` (reading-tsui-cool-3-tick a), JHazen's `freesound/679118` and kyles's `freesound/450806` (reading-tsui-cool-3-on a).

Reused for the capybara's cool meter on Reading a .tsui file (2026-12-25), nothing new fetched, recordings listed above: Sauli's `freesound/642748` (reading-tsui-cool-1-wind a) and lmbubec's `freesound/119794` (reading-tsui-cool-1-quiver a).

Reused for the knife switch, each listed above, nothing new fetched: `freesound/131599` and `freesound/512471` (reading-tsui-cool-5-slam a), `freesound/723999` (reading-tsui-cool-5-arm a), `freesound/552026` (reading-tsui-cool-5-strain a).

For the garden thermometer on Reading a .tsui file:

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/323002/323002.mp3` | Glass bowl slides across countertop.wav | https://freesound.org/people/asagatov/sounds/323002/ | asagatov | CC0 1.0 | 2026-12-25 | reading-tsui-cool-4-slide a |
| `freesound/342546/342546.mp3` | Ice cracking | https://freesound.org/people/timbreknight/sounds/342546/ | timbreknight | CC0 1.0 | 2026-12-25 | reading-tsui-cool-4-ice a |

For the capybara's tyre pump on Reading a .tsui file (landing glasses reuse reading-tsui-value-2-on, listed above):

| File | Title | Page | Author | Licence | Fetched | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/361771/361771.mp3` | Hand Pump | https://freesound.org/people/Jofae/sounds/361771/ | Jofae | CC0 1.0 | 2026-12-25 | reading-tsui-cool-2-stroke a |
| `freesound/326756/326756.mp3` | balloon deflate | https://freesound.org/people/hareball101/sounds/326756/ | hareball101 | CC0 1.0 | 2026-12-25 | reading-tsui-cool-2-raspberry a |
| `freesound/765811/765811.mp3` | Balloon Deflate | https://freesound.org/people/Ow.ethan.james/sounds/765811/ | Ow.ethan.james | CC0 1.0 | 2026-12-25 | reading-tsui-cool-2-raspberry a |
## Freesound, added for the talking hat whose tip you tug
Every cut but the creak goes through one hall echo, made by `recipes/reading-tsui-hat-1-hall.sh`.
| `freesound/170776/170776.mp3` | hmmm question.wav | https://freesound.org/people/esperar/sounds/170776/ | esperar | CC0 1.0 | 2026-12-25 | reading-tsui-hat-1-hmm a, reading-tsui-hat-1-what a |
| `freesound/170779/170779.mp3` | OneHmm-question.wav | https://freesound.org/people/esperar/sounds/170779/ | esperar | CC0 1.0 | 2026-12-25 | reading-tsui-hat-1-hmm a |
| `freesound/867879/867879.mp3` | Hmm RTS Select Male NPC | https://freesound.org/people/VSE00/sounds/867879/ | VSE00 | CC0 1.0 | 2026-12-25 | reading-tsui-hat-1-hmm a |
| `freesound/818157/818157.mp3` | Sadiquecat MKE600 - Hesitant - Hmm suspicious | https://freesound.org/people/Sadiquecat/sounds/818157/ | Sadiquecat | CC0 1.0 | 2026-12-25 | reading-tsui-hat-1-what a |
| `freesound/565866/565866.mp3` | Clearing throat.wav | https://freesound.org/people/tgerginov/sounds/565866/ | tgerginov | CC0 1.0 | 2026-12-25 | reading-tsui-hat-1-mutter a, reading-tsui-hat-1-what a, reading-tsui-hat-1-poke a |
| `freesound/569568/569568.mp3` | Sigh - man - voice - breath in nose - breath out mouth.wav | https://freesound.org/people/ValentinPetiteau/sounds/569568/ | ValentinPetiteau | CC0 1.0 | 2026-12-25 | reading-tsui-hat-1-sigh a |
| `freesound/859347/859347.mp3` | Yelling Eyoh in Empty Parking Garage | https://freesound.org/people/qubodup/sounds/859347/ | qubodup | CC0 1.0 | 2026-12-25 | reading-tsui-hat-1-shout a |
| `freesound/557375/557375.mp3` | Voice_Man_hey_calling_far_away_shout.wav | https://freesound.org/people/ValentinPetiteau/sounds/557375/ | ValentinPetiteau | CC0 1.0 | 2026-12-25 | reading-tsui-hat-1-shout a |
| `freesound/559003/559003.mp3` | Slow Leather Stretch | https://freesound.org/people/OldCouches/sounds/559003/ | OldCouches | CC0 1.0 | 2026-12-25 | reading-tsui-hat-1-creak a |
| `freesound/536187/536187.mp3` | Leather Creak / Stretching | https://freesound.org/people/IENBA/sounds/536187/ | IENBA | CC0 1.0 | 2026-12-25 | reading-tsui-hat-1-creak a |
Reused, listed above: SilentStrikeZ's `freesound/389642` (mutter a, poke a), CHallSmith's `freesound/870655` and jahjahjahjah's `freesound/805297` (goose a), Stevedrums's `freesound/393402` (raccoon a), noah0189's `freesound/264499` (moth a), OwlStorm's `freesound/151219` (clap a), magnuswaker's `freesound/531755`, haus.the.child's `freesound/829847` and relachi's `freesound/415657` (gulp a), zembacraftworks's `freesound/428336` and `freesound/428337` (snap a), j1987's `freesound/237047` (land a), and Kenney's soft impacts (land a) and wooden footsteps (feet a); each event is `reading-tsui-hat-1-` and that name.
### Freesound, added for the talking hat, take 3, the puppet (2026-12-25)
| `freesound/536967/536967.mp3` | Indistinct deep male mumble | https://freesound.org/people/dynamique/sounds/536967/ | dynamique | CC0 1.0 | 2026-12-25 | reading-tsui-hat-3-hmm a, reading-tsui-hat-3-mutter a, reading-tsui-hat-3-grunt a |
| `freesound/843333/843333.mp3` | Man Roar in anger or pain | https://freesound.org/people/SPAudiobooks/sounds/843333/ | SPAudiobooks | CC0 1.0 | 2026-12-25 | reading-tsui-hat-3-shout a |
| `freesound/530127/530127.mp3` | A Hundred Year Old Man's Cough.wav | https://freesound.org/people/FullMetalJedi/sounds/530127/ | FullMetalJedi | CC0 1.0 | 2026-12-25 | reading-tsui-hat-3-cough a |
| `freesound/693457/693457.mp3` | moth1.wav | https://freesound.org/people/HYPERBLOODHELL/sounds/693457/ | HYPERBLOODHELL | CC0 1.0 | 2026-12-25 | reading-tsui-hat-3-wings a, reading-tsui-hat-3-moth a |
| `freesound/637445/637445.mp3` | racoon gecker.wav | https://freesound.org/people/h_sylvan/sounds/637445/ | h_sylvan | CC0 1.0 | 2026-12-25 | reading-tsui-hat-3-raccoon a |
| `freesound/740196/740196.mp3` | Goose Honks - Multiple | https://freesound.org/people/el_boss/sounds/740196/ | el_boss | CC0 1.0 | 2026-12-25 | reading-tsui-hat-3-goose a |
| `freesound/863035/863035.mp3` | Small Audience Cheer | https://freesound.org/people/Robo9418/sounds/863035/ | Robo9418 | CC0 1.0 | 2026-12-25 | reading-tsui-hat-3-goose a |
| `freesound/353923/353923.mp3` | yay.wav | https://freesound.org/people/dr_skitz/sounds/353923/ | dr_skitz | CC0 1.0 | 2026-12-25 | reading-tsui-hat-3-raccoon a |
| `freesound/274510/274510.mp3` | 3 Men Cheering | https://freesound.org/people/jbeetle/sounds/274510/ | jbeetle | CC0 1.0 | 2026-12-25 | reading-tsui-hat-3-raccoon a |
| `freesound/536187/536187.mp3` | Leather Creak / Stretching | https://freesound.org/people/IENBA/sounds/536187/ | IENBA | CC0 1.0 | 2026-12-25 | reading-tsui-hat-3-creak a |
Reused, each listed above: `freesound/531755`, `829847` and `415657` (reading-tsui-hat-3-gulp a), `freesound/393402` (reading-tsui-hat-3-raccoon a), `freesound/151219` (reading-tsui-hat-3-sloth a), `freesound/870651` (reading-tsui-hat-3-moth a), Kenney's `impactSoft_medium_000`, `002`, `004` (reading-tsui-hat-3-slap a) and `footstep_wood_000` to `002` (reading-tsui-hat-3-steps a). Every cut went through one light stone-hall echo made with ffmpeg by `raw/hat-3-hall/hall.sh`.
### Freesound, added for the hat you hold down on Reading a .tsui file (2026-12-25)
Every recording for `/_reading-tsui-hat-5` first goes through one hall echo, `scripts/audio/reading-tsui-hat-5-hall.sh`.
| `freesound/528895/528895.mp3` | ManYell.wav | https://freesound.org/people/1368aa/sounds/528895/ | 1368aa | CC0 1.0 | 2026-12-25 | reading-tsui-hat-5-shout a |
| `freesound/527737/527737.mp3` | Angry frustrated and disappointed - Male - Various Sounds.wav | https://freesound.org/people/khenshom/sounds/527737/ | khenshom | CC0 1.0 | 2026-12-25 | reading-tsui-hat-5-blurt a |
| `freesound/464676/464676.mp3` | MaleDeepGrunt_full.wav | https://freesound.org/people/BranndyBottle/sounds/464676/ | BranndyBottle | CC0 1.0 | 2026-12-25 | reading-tsui-hat-5-strain a |
| `freesound/464678/464678.mp3` | MaleDeepGrunt2.wav | https://freesound.org/people/BranndyBottle/sounds/464678/ | BranndyBottle | CC0 1.0 | 2026-12-25 | reading-tsui-hat-5-strain a |
| `freesound/464681/464681.mp3` | MaleGrunt1.wav | https://freesound.org/people/BranndyBottle/sounds/464681/ | BranndyBottle | CC0 1.0 | 2026-12-25 | reading-tsui-hat-5-strain a |
| `freesound/210431/210431.mp3` | Hem & Throat-Clearing | https://freesound.org/people/qubodup/sounds/210431/ | qubodup | CC0 1.0 | 2026-12-25 | reading-tsui-hat-5-hem a |
| `freesound/57204/57204.mp3` | Men Shouting Hey.wav | https://freesound.org/people/Jace/sounds/57204/ | Jace | CC0 1.0 | 2026-12-25 | reading-tsui-hat-5-goose a |
| `freesound/740196/740196.mp3` | Goose Honks - Multiple | https://freesound.org/people/el_boss/sounds/740196/ | el_boss | CC0 1.0 | 2026-12-25 | reading-tsui-hat-5-goose a |
| `freesound/868092/868092.mp3` | Finger Snap x9 | https://freesound.org/people/KINIT%C3%98.dev/sounds/868092/ | KINITØ.dev | CC0 1.0 | 2026-12-25 | reading-tsui-hat-5-moth a |
| `freesound/536187/536187.mp3` | Leather Creak / Stretching | https://freesound.org/people/IENBA/sounds/536187/ | IENBA | CC0 1.0 | 2026-12-25 | reading-tsui-hat-5-creak a |
| `freesound/584396/584396.mp3` | belt leather creaking | https://freesound.org/people/breadparticles/sounds/584396/ | breadparticles | CC0 1.0 | 2026-12-25 | reading-tsui-hat-5-creak a, reading-tsui-hat-5-land a |
| `freesound/338213/338213.mp3` | leather creaking 2.wav | https://freesound.org/people/unreadpages/sounds/338213/ | unreadpages | CC0 1.0 | 2026-12-25 | reading-tsui-hat-5-stretch a |
Reused, listed above: SilentStrikeZ's `freesound/389642` (reading-tsui-hat-5-clue a, -habit a), Stevedrums's `freesound/393402` (-raccoon a), florian_reinke's `freesound/63530` and OwlStorm's `freesound/151219` (-sloth a), deleted_user_2104797's `freesound/324897` (-ouch a), magnuswaker's `freesound/531755`, haus.the.child's `freesound/829847` and relachi's `freesound/415657` (-gulp a), Crinkem's `freesound/501015` (-squash a), j1987's `freesound/237047` (-squash a, -tug a), Kenney's soft and carpet impacts (-land a, -steps a).
Fetched for the slingshot hat, take 6 of the talking hat (2026-12-25), Freesound previews. Every clip is put in one stone hall with ffmpeg:
| `freesound/680092/680092.mp3` | Grumbling.wav | https://freesound.org/people/Belizarius/sounds/680092/ | Belizarius | CC0 1.0 | 2026-12-25 | reading-tsui-hat-6-hmm a, reading-tsui-hat-6-mutter a |
| `freesound/394231/394231.mp3` | Hmm reflexion male voice thinking | https://freesound.org/people/daalvinz/sounds/394231/ | daalvinz | CC0 1.0 | 2026-12-25 | reading-tsui-hat-6-hmm a |
| `freesound/452860/452860.mp3` | ClearingThroat.WAV | https://freesound.org/people/jrsevers3/sounds/452860/ | jrsevers3 | CC0 1.0 | 2026-12-25 | reading-tsui-hat-6-hmm a |
| `freesound/623441/623441.mp3` | "HA!" - NO reverb.wav | https://freesound.org/people/WelvynZPorterSamples/sounds/623441/ | WelvynZPorterSamples | CC0 1.0 | 2026-12-25 | reading-tsui-hat-6-shout a |
| `freesound/213232/213232.mp3` | Huh-haaa! (dry) | https://freesound.org/people/unfa/sounds/213232/ | unfa | CC0 1.0 | 2026-12-25 | reading-tsui-hat-6-shout a |
| `freesound/859347/859347.mp3` | Yelling Eyoh in Empty Parking Garage | https://freesound.org/people/qubodup/sounds/859347/ | qubodup | CC0 1.0 | 2026-12-25 | reading-tsui-hat-6-shout a |
| `freesound/863035/863035.mp3` | Small Audience Cheer | https://freesound.org/people/Robo9418/sounds/863035/ | Robo9418 | CC0 1.0 | 2026-12-25 | reading-tsui-hat-6-raccoon a |
| `freesound/400590/400590.mp3` | Small crowd cheering | https://freesound.org/people/misjoc/sounds/400590/ | misjoc | CC0 1.0 | 2026-12-25 | reading-tsui-hat-6-raccoon a |
| `freesound/498068/498068.mp3` | hey_cheers2.wav | https://freesound.org/people/16H_Panska_Stejskal_David/sounds/498068/ | 16H_Panska_Stejskal_David | CC0 1.0 | 2026-12-25 | reading-tsui-hat-6-raccoon a |
| `freesound/334209/334209.mp3` | Eating Crisps | https://freesound.org/people/WasabiWielder/sounds/334209/ | WasabiWielder | CC0 1.0 | 2026-12-25 | reading-tsui-hat-6-raccoon a |
Reused for the slingshot hat, no new download: Crinkem's `freesound/501015` (reading-tsui-hat-6-grab a, -stretch a, -home a), Megashot12's `freesound/731645` (-stretch a), Mikes-MultiMedia's `freesound/368711`, magnuswaker's `freesound/531755` and haus.the.child's `freesound/829847` (-gulp a), Qvantor's `freesound/882279` and deleted_user_6479820's `freesound/393811`, `393814`, `394101` (-launch a), zembacraftworks's `freesound/428336` and `428337` (-land a, -home a), Krokulator's `freesound/653911` (-candle a), Stevedrums's `freesound/393402`, CHallSmith's `freesound/870655`, zut50's `freesound/162395` and jahjahjahjah's `freesound/805297` (-goose a), OwlStorm's `freesound/151219` (-sloth a), noah0189's `freesound/264499` (-moth a), balloonhead's `freesound/362335` (-ow a), deleted_user_2104797's `freesound/324897` (-ouch a), SilentStrikeZ's `freesound/389642` (-grumble a), and Kenney's soft and wood impacts and wood footsteps (-land a, -candle a, -feet a).
Fetched for the endless list on Reading a .tsui file (2026-12-25), Freesound previews, CC0 1.0, each licence read on its own page. Every cut was put through one stone hall echo with ffmpeg (a 0.9 s decay, about 20 dB under the recording) and saved in `reading-tsui-hat-2-hall/`:
| File | Source | Page | Author | Licence | Fetched | Used |
| `freesound/680092/680092.mp3` | Grumbling.wav | https://freesound.org/people/Belizarius/sounds/680092/ | Belizarius | CC0 1.0 | 2026-12-25 | reading-tsui-hat-2-hmm a, reading-tsui-hat-2-mutter a |
| `freesound/867879/867879.mp3` | Hmm RTS Select Male NPC | https://freesound.org/people/VSE00/sounds/867879/ | VSE00 | CC0 1.0 | 2026-12-25 | reading-tsui-hat-2-hmm a |
| `freesound/850702/850702.mp3` | Male Inhale And Sigh | https://freesound.org/people/IENBA/sounds/850702/ | IENBA | CC0 1.0 | 2026-12-25 | reading-tsui-hat-2-breath a |
| `freesound/859347/859347.mp3` | Yelling Eyoh in Empty Parking Garage | https://freesound.org/people/qubodup/sounds/859347/ | qubodup | CC0 1.0 | 2026-12-25 | reading-tsui-hat-2-shout a |
| `freesound/527740/527740.mp3` | Hey - Men Shouting together - Jewish Wedding | https://freesound.org/people/khenshom/sounds/527740/ | khenshom | CC0 1.0 | 2026-12-25 | reading-tsui-hat-2-shout a |
| `freesound/220820/220820.mp3` | Awful shout man.wav | https://freesound.org/people/EricSueiro/sounds/220820/ | EricSueiro | CC0 1.0 | 2026-12-25 | reading-tsui-hat-2-shout a |
| `freesound/264377/264377.mp3` | small crowd cheering | https://freesound.org/people/HowardV/sounds/264377/ | HowardV | CC0 1.0 | 2026-12-25 | reading-tsui-hat-2-goose a |
| `freesound/859009/859009.mp3` | Small Auditorium Crowd Applause and Cheering | https://freesound.org/people/ElevatorFan2020/sounds/859009/ | ElevatorFan2020 | CC0 1.0 | 2026-12-25 | reading-tsui-hat-2-raccoon a |
| `freesound/870651/870651.mp3` | Group Ooh 2 | https://freesound.org/people/CHallSmith/sounds/870651/ | CHallSmith | CC0 1.0 | 2026-12-25 | reading-tsui-hat-2-moth a |
| `freesound/202107/202107.mp3` | Unrolling Scroll.wav | https://freesound.org/people/spookymodem/sounds/202107/ | spookymodem | CC0 1.0 | 2026-12-25 | reading-tsui-hat-2-run a |
| `freesound/753282/753282.mp3` | Parchment - Unroll | https://freesound.org/people/Vrymaa/sounds/753282/ | Vrymaa | CC0 1.0 | 2026-12-25 | reading-tsui-hat-2-tick a |
| `freesound/852536/852536.mp3` | EarlyFiles-TSR-Yell-Male Yell 1-Group Yell | https://freesound.org/people/CAT-FOX_ALEX/sounds/852536/ | CAT-FOX_ALEX | CC0 1.0 | 2026-12-25 | no |
Also used for the endless list, same recordings as listed above: `freesound/805297` jahjahjahjah (reading-tsui-hat-2-goose a), `freesound/151219` OwlStorm (-sloth a), `freesound/531755` magnuswaker and `freesound/368711` Mikes-MultiMedia (-gulp a), `freesound/501015` Crinkem (-leap a), `freesound/435534` vintage2005 (-drop a), and Kenney's `footstep_carpet_000-002.ogg` (-feet a, -away a), `impactSoft_medium_000-002.ogg` (-drop a, -stool a), `impactWood_light_000, 001, 003.ogg` (-stool a).
## Freesound, added for the wand take of the talking hat on Reading a .tsui file
Each licence was read on the sound's own page. `reading-tsui-hat-4/make.sh` cuts them as listed in `cuts.txt` and adds one echo, the same for every file, so they share a hall.
| `freesound/221546/221546.mp3` | Yell EEEH | https://freesound.org/people/joseppujol/sounds/221546/ | joseppujol | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-shout a |
| `freesound/859347/859347.mp3` | Yelling Eyoh in Empty Parking Garage | https://freesound.org/people/qubodup/sounds/859347/ | qubodup | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-shout a |
| `freesound/328842/328842.mp3` | hey_give_it_back.wav | https://freesound.org/people/deleted_user_958643/sounds/328842/ | deleted_user_958643 | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-shout a |
| `freesound/394231/394231.mp3` | Hmm reflexion male voice thinking | https://freesound.org/people/daalvinz/sounds/394231/ | daalvinz | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-hmm a |
| `freesound/680092/680092.mp3` | Grumbling.wav | https://freesound.org/people/Belizarius/sounds/680092/ | Belizarius | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-hmm a, reading-tsui-hat-4-mutter a |
| `freesound/447496/447496.mp3` | to clear one's throat | https://freesound.org/people/florianreichelt/sounds/447496/ | florianreichelt | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-hmm a |
| `freesound/545203/545203.mp3` | Disapproving male grunt | https://freesound.org/people/zeteny_zpx/sounds/545203/ | zeteny_zpx | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-sulk a |
| `freesound/801415/801415.mp3` | Doubt - hmm tst not convinced | https://freesound.org/people/Sadiquecat/sounds/801415/ | Sadiquecat | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-sulk a |
| `freesound/464677/464677.mp3` | MaleDeepGrunt3.wav | https://freesound.org/people/BranndyBottle/sounds/464677/ | BranndyBottle | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-sulk a |
| `freesound/852097/852097.mp3` | Heavy Cheering from Students in a School Auditorium | https://freesound.org/people/ElevatorFan2020/sounds/852097/ | ElevatorFan2020 | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-goose a |
| `freesound/149192/149192.mp3` | geese honking | https://freesound.org/people/videog/sounds/149192/ | videog | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-goose a |
| `freesound/480738/480738.mp3` | R02-15-Small Group Cheering and Clapping.wav | https://freesound.org/people/craigsmith/sounds/480738/ | craigsmith | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-raccoon a |
| `freesound/264377/264377.mp3` | small crowd cheering | https://freesound.org/people/HowardV/sounds/264377/ | HowardV | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-raccoon a |
| `freesound/870651/870651.mp3` | Group Ooh 2 | https://freesound.org/people/CHallSmith/sounds/870651/ | CHallSmith | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-moth a |
| `freesound/752711/752711.mp3` | Voice_Crowd_Small_Expression_Laugh_Stereo | https://freesound.org/people/Nox_Sound/sounds/752711/ | Nox_Sound | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-laugh a |
| `freesound/678668/678668.mp3` | AF Crowd Small Laugh.wav | https://freesound.org/people/mglennsound/sounds/678668/ | mglennsound | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-laugh a |
| `freesound/789991/789991.mp3` | Single clap | https://freesound.org/people/randbsoundbites/sounds/789991/ | randbsoundbites | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-sloth a |
| `freesound/559079/559079.mp3` | Foley_Leather_Stress_Mono.wav | https://freesound.org/people/Nox_Sound/sounds/559079/ | Nox_Sound | CC0 1.0 | 2026-12-25 | reading-tsui-hat-4-creak a |
Reused for the wand hat, each listed above: `freesound/264499` (reading-tsui-hat-4-moth a), `freesound/151219` (reading-tsui-hat-4-sloth a), `freesound/465697` and `freesound/528623` (reading-tsui-hat-4-owl a), `freesound/368711`, `freesound/531755` and `freesound/829847` (reading-tsui-hat-4-gulp a), `freesound/393811`, `freesound/393814` and `freesound/394101` (reading-tsui-hat-4-swish a), `freesound/855844` and `freesound/855286` (reading-tsui-hat-4-whip a), `freesound/428336`, `freesound/428337` and `freesound/495390` (reading-tsui-hat-4-off a), `freesound/494797` and `freesound/495390` (reading-tsui-hat-4-land a), and Kenney soft, wood and carpet impacts (reading-tsui-hat-4-land a, reading-tsui-hat-4-seat a, reading-tsui-hat-4-wood a, reading-tsui-hat-4-feet a).
| `freesound/706208/706208.mp3` | Notepad page flips | https://freesound.org/people/Alimen6/sounds/706208/ | Alimen6 | CC0 1.0 | 2026-11-27 | build-storage-notebook-turn b, build-storage-notebook-turn-back b, pages-catchall-r6-5-tab a, reading-tsui-sort-3-page a |
Reused for the scarf on `/_reading-tsui-sort-5`, no new download, each listed above: renrenrenrenren's `freesound/722675` (reading-tsui-sort-5-slide a), j1987's `freesound/237047` and Kenney's soft impacts (reading-tsui-sort-5-knot a).
## Freesound, added for the school bag take of /start/reading-tsui (sort-4)
Each licence was read on the sound's own page. `reading-tsui-sort-4/make.sh` cuts them as listed in `cuts.txt` and puts them in the same hall as the wand hat.
| `freesound/374125/374125.mp3` | Trumpet - staccato - E#5 | https://freesound.org/people/sgossner/sounds/374125/ | sgossner | CC0 1.0 | 2026-12-25 | reading-tsui-sort-4-trumpet a |
| `freesound/369912/369912.mp3` | trumpet-E4 | https://freesound.org/people/germanio/sounds/369912/ | germanio | CC0 1.0 | 2026-12-25 | reading-tsui-sort-4-trumpet a |
| `freesound/258107/258107.mp3` | overall quality of single note - trumpet - B5 | https://freesound.org/people/fuannnakimochi/sounds/258107/ | fuannnakimochi | CC0 1.0 | 2026-12-25 | reading-tsui-sort-4-trumpet a |
| `freesound/743963/743963.mp3` | Twin Bell Alarm Clock Continuous Ringing | https://freesound.org/people/cryptidcat/sounds/743963/ | cryptidcat | CC0 1.0 | 2026-12-25 | reading-tsui-sort-4-clock a, reading-tsui-sort-4-ring a |
| `freesound/594517/594517.mp3` | Pillow falling 21100214.wav | https://freesound.org/people/werrie.f_/sounds/594517/ | werrie.f_ | CC0 1.0 | 2026-12-25 | reading-tsui-sort-4-pillow a |
| `freesound/640869/640869.mp3` | pillow punch | https://freesound.org/people/CaptainYulef/sounds/640869/ | CaptainYulef | CC0 1.0 | 2026-12-25 | reading-tsui-sort-4-pillow a |
| `freesound/707325/707325.mp3` | Hitting table with pillow, aggressively and softly.wav | https://freesound.org/people/mht23SD/sounds/707325/ | mht23SD | CC0 1.0 | 2026-12-25 | reading-tsui-sort-4-pillow a |
Reused for the school bag, each listed above: `freesound/151216` (reading-tsui-sort-4-burger a), `freesound/637099` (reading-tsui-sort-4-lantern a), `freesound/188044` (reading-tsui-sort-4-zip a), and the hall's `reading-tsui-hat-4` voices, crowds, feet, seat and landing.
`reading-tsui-sort-2` plays the `reading-tsui-hat-2` sounds listed above. Its one own sound, `reading-tsui-sort-2-step`, is a single footstep from the same `reading-tsui-hat-2-hall/footstep_carpet` cuts (Kenney Impact Sounds, CC0 1.0).
Also used for the sheep cannon, take 2 of the six new ideas for Reading a .tsui file (2026-12-25), no new downloads; each source is credited above: `freesound/162455` (reading-tsui-new-2-boom a), `414541` (-baa a), `495117` and `495118` (-splat a), `585744` (-splash a), `520146` (-stuck a), `802697` (-rope a), `193058` (-click a), `393811` (-hop a)
## Freesound, added for the barbell take of /start/reading-tsui (new-1)
Each licence was read on the sound's own page. `freesound/442772` (Slime Squish, listed above) is also used, in reading-tsui-new-1-flat a.
| File | Title | Page | Author | Licence | Date | Used |
| `freesound/210145/210145.mp3` | 20131202_Hantelscheiben_H2nXY.wav | https://freesound.org/people/Soundscape_Leuphana/sounds/210145/ | Soundscape_Leuphana | CC0 1.0 | 2026-12-25 | reading-tsui-new-1-clank a |
| `freesound/766862/766862.mp3` | OBJGym-Int_GymPlatesDrop_Zus_OwSfx_Hard | https://freesound.org/people/ZusIsKing/sounds/766862/ | ZusIsKing | CC0 1.0 | 2026-12-25 | reading-tsui-new-1-floor a |
| `freesound/766863/766863.mp3` | OBJGym-Int_WeightRerack_Zus_OwSfx_Hard | https://freesound.org/people/ZusIsKing/sounds/766863/ | ZusIsKing | CC0 1.0 | 2026-12-25 | reading-tsui-new-1-rack a |
| `freesound/610741/610741.mp3` | BarbellDrop.wav | https://freesound.org/people/Silvia0008/sounds/610741/ | Silvia0008 | CC0 1.0 | 2026-12-25 | reading-tsui-new-1-flat a |
| `freesound/435748/435748.mp3` | Guineapig | https://freesound.org/people/RICHERlandTV/sounds/435748/ | RICHERlandTV | CC0 1.0 | 2026-12-25 | reading-tsui-new-1-up a, reading-tsui-new-1-strain a |
| `freesound/815243/815243.mp3` | hamster Squeak， animal sound ， | https://freesound.org/people/lusania/sounds/815243/ | lusania | CC0 1.0 | 2026-12-25 | reading-tsui-new-1-flag a |
Reused for the card dates of /start/reading-tsui (new-3), no new download, each listed above: Kenney's `card-slide-1`, `4`, `6` (reading-tsui-new-3-throw a), `impactMetal_heavy_000`, `002`, `004` and `impactPlate_heavy_000` to `002` (-clang a); `freesound/353233` and `freesound/393402` (-married a), `freesound/403773` (-sniff a), `freesound/136542` (-sparks a), `freesound/168712` (-ice a), `freesound/324538` (-bang a), `freesound/424871` (-crickets a), `freesound/706532` (-breeze a); and the `reading-tsui-hat-5-hall/cloth` cuts (-hat a).
| `freesound/813120/813120.mp3` | Tiny Dog Bark | https://freesound.org/people/qubodup/sounds/813120/ | qubodup | CC0 1.0 | 2026-11-28 | build-shared-fetching-yip a, reading-tsui-new-6-yip a |
| `freesound/208111/208111.mp3` | Poof of Smoke | https://freesound.org/people/Planman/sounds/208111/ | Planman | CC0 1.0 | 2026-12-06 | links-navigate-r6-lamp-poof a, reading-tsui-new-6-poof a |
Reused for the falling arrows on Reading a .tsui file (2026-12-25), nothing new fetched, recordings listed above: CrownieYT's `freesound/445673` (reading-tsui-mat-2-slap a), _stubb's `freesound/389634` and Kenney impact `impactSoft_heavy_000` to `002` (reading-tsui-mat-2-fall a), deleted_user_2104797's `freesound/324897` (reading-tsui-mat-2-aww a); reused events `reading-tsui-steps-6-kick`, `-snare`, `-crash` and `shared-god-cheer` a.
Reused for the flamingo whose foot you hold on Reading a .tsui file (2026-12-25), nothing new fetched, recordings listed above: `freesound/445673` (reading-tsui-mat-3-slap a), `freesound/389634` (reading-tsui-mat-3-wings a), Megashot12's `freesound/731645` (reading-tsui-mat-3-stretch a) and Qvantor's `freesound/882279` (reading-tsui-mat-3-twang a).
Reused for the three wheels on Reading a .tsui file (2026-12-25), nothing new fetched, recordings listed above, CC0 1.0: leocb's `freesound/752284` (reading-tsui-mat-5-roll a), GammaGool's `freesound/855313` (reading-tsui-mat-5-stop a), CrownieYT's `freesound/445673` (reading-tsui-mat-5-foot a), _stubb's `freesound/389634` and the crash cymbal `freesound/581472` (reading-tsui-mat-5-tada a), Sonicquinn's `freesound/528419` and raubana's `freesound/82027` (reading-tsui-mat-5-banana a), deleted_user_2104797's `freesound/164557`, MTJohnson's `freesound/444430` and domrodrig's `freesound/119107` with the same cymbal (reading-tsui-mat-5-toast a). The drums are the dance mat's own, reading-tsui-steps-6.
Fetched for the dance-off on Reading a .tsui file, licence read on each page:
| `freesound/825293/825293.mp3` | Haigur-1 | https://freesound.org/people/inspire153/sounds/825293/ | inspire153 | CC0 1.0 | 2026-12-25 | reading-tsui-mat-6-croak a |
| `freesound/561020/561020.mp3` | Light, slow uncomfortable clapping | https://freesound.org/people/TurboFool/sounds/561020/ | TurboFool | CC0 1.0 | 2026-12-25 | reading-tsui-mat-6-clap a |
| `freesound/657827/657827.mp3` | metal coffee cup clangs.flac | https://freesound.org/people/breadparticles/sounds/657827/ | breadparticles | CC0 1.0 | 2026-12-25 | reading-tsui-mat-6-cup a |
Reused events: the drums `reading-tsui-steps-6-*`, `reading-tsui-mat-1-foot`, `reading-tsui-mat-1-wings` and `shared-god-cheer` a.
For the whispering tower on Reading a .tsui file:
| `freesound/584650/584650.mp3` | Short Whisper | https://freesound.org/people/LisadiKaprio/sounds/584650/ | LisadiKaprio | CC0 1.0 | 2026-12-25 | reading-tsui-new-5-whisper a |
| `freesound/876917/876917.mp3` | Rubber stretch 2 | https://freesound.org/people/ottoojala/sounds/876917/ | ottoojala | CC0 1.0 | 2026-12-25 | reading-tsui-new-5-stretch a |
Reused for it, listed above: craigsmith's `freesound/479814` (reading-tsui-new-5-shout a), baidonovan's `freesound/187354` (reading-tsui-new-5-snap a) and Kenney's medium soft impacts (reading-tsui-new-5-land a).
Reused for the king under three pins on Reading a .tsui file (2026-12-25), nothing new fetched, recordings listed above: qubodup's `freesound/743259` (reading-tsui-new-4-pin a), harrisonlace's `freesound/829499` (-home a), Dvideoguy's `freesound/207781` (-water a), LilMati's `freesound/506505` (-lava a), ekfink's `freesound/235487` (-gold a) and Ekrcoaster's `freesound/666290` (-steam a).
Reused for the puppet strings on Reading a .tsui file, nothing new fetched, recordings listed above: the drums and crash `reading-tsui-steps-6-*`, `reading-tsui-mat-1-foot` a, `reading-tsui-mat-1-wings` a and `concepts-computed-level-creak` c.

Fetched for the flamingo's cheer on Reading a .tsui file, licence read on each page:

| File | Title | Page | Author | Licence | Date | Used |
| --- | --- | --- | --- | --- | --- | --- |
| `freesound/752709/752709.mp3` | Voice_Crowd_Small_Expression_Applause_Cheer_Stereo | https://freesound.org/people/Nox_Sound/sounds/752709/ | Nox_Sound | CC0 1.0 | 2026-12-26 | start-reading-tsui-dance-cheer a |
| `freesound/267249/267249.mp3` | BerlinGameScene.com Crowd Cheer 1 | https://freesound.org/people/BerlinGameScene/sounds/267249/ | BerlinGameScene | CC0 1.0 | 2026-12-26 | start-reading-tsui-dance-cheer b |
| `freesound/182571/182571.mp3` | Short Crowd Cheer.flac | https://freesound.org/people/qubodup/sounds/182571/ | qubodup | CC0 1.0 | 2026-12-26 | start-reading-tsui-dance-cheer c |
| `freesound/665089/665089.mp3` | Flamingoes and Ducks Lagoon | https://freesound.org/people/ambiphonic/sounds/665089/ | ambiphonic | CC0 1.0 | 2026-12-26 | start-reading-tsui-dance-cheer d |
| `freesound/789631/789631.mp3` | Pizzabox hit Multi-take Raw-MS | https://freesound.org/people/Sadiquecat/sounds/789631/ | Sadiquecat | CC0 1.0 | 2026-12-27 | guide-pizza-box a |
| `freesound/360790/360790.mp3` | snijden_champignons.wav | https://freesound.org/people/dutchlady/sounds/360790/ | dutchlady | CC0 1.0 | 2026-12-27 | guide-order-topping b |
| `freesound/106131/106131.mp3` | leafrustle.wav | https://freesound.org/people/j1987/sounds/106131/ | j1987 | CC0 1.0 | 2026-12-27 | guide-order-topping c |
| `freesound/364740/364740.mp3` | open-cardboard-box-compartment.wav | https://freesound.org/people/newagesoup/sounds/364740/ | newagesoup | CC0 1.0 | 2026-12-27 | guide-pizza-box b |
| `freesound/818930/818930.mp3` | Open or Uncork Champagne Bottle 1 | https://freesound.org/people/Centraca/sounds/818930/ | Centraca | CC0 1.0 | 2026-12-27 | guide-live-cork a |
| `freesound/579105/579105.mp3` | champagne fizz.WAV | https://freesound.org/people/jonsept/sounds/579105/ | jonsept | CC0 1.0 | 2026-12-27 | guide-live-cork a |
