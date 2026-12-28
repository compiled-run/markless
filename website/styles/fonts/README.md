# Fonts

The site serves `Recursive-upright-300-800.woff2` (108 KB) in place of `Recursive-variable.woff2` (298 KB), which stays here as the source.

It is the same font with the slant pinned upright (`slnt=0`, `CRSV=0.5`) and the weight axis cut to 300-800. The lower end stays at the font's own default, 300, so the default outlines are unchanged; screenshots of code and prose pages differ from the original only in a few hundred isolated edge pixels (at most 30/255 in one colour channel) from rounding the remaining variation deltas. Every character, glyph, feature and the `MONO` and `CASL` axes are kept. A crawl of every built page in Chromium (2026-11-25) found Recursive drawn only upright, at weights 400 to 800. `MONO` stays because some figures draw Recursive text with `MONO` 0.

Made with fontTools 4.60.1, from this folder:

```sh
uvx --from 'fonttools==4.60.1' --with brotli fonttools varLib.instancer Recursive-variable.woff2 slnt=0 CRSV=0.5 wght=300:800 -o Recursive-upright-300-800.woff2
```

If text needs Recursive italic, or a weight above 800, serve the original again (or make a new instance) and widen `font-style` / `font-weight` in its entry in `../fonts.ts`.

## Joy Elia

Joy Elia is licensed, so its files are not in the repository and git ignores them here. The site uses it when the four files it serves (`JoyElia-Regular-site.woff2`, `JoyElia-Regular.woff`, `JoyElia-Bold-site.woff2`, `JoyElia-Bold.woff`) are in this folder, and draws Shantell Sans in its place when none is. A partial set stops the build. The build decides once, from which files are here: `website/tooling/brand-font.ts`.

To put the files here, keep them in `~/.markless-private/fonts/joy-elia` (or a folder named by `MARKLESS_PRIVATE_FONTS`) and run `node website/scripts/brand-font.ts`. It copies them and prints which face the next build uses. On a build machine, set `MARKLESS_PRIVATE_ASSETS_REPO` and `MARKLESS_PRIVATE_ASSETS_TOKEN` to fetch the files.

The site serves `JoyElia-Regular-site.woff2` (106,608 B) and `JoyElia-Bold-site.woff2` (100,580 B) in place of `JoyElia-Regular.woff2` (111,472 B) and `JoyElia-Bold.woff2` (105,016 B), which stay here as the sources (the `.woff` files are the old-browser fallback and are unchanged).

Most of each file is outlines: 290 glyphs, about 54,000 points, of which 140 glyphs are second and third drawings of each letter (`.ss01`, `.ss02`) that the default-on `calt` feature rotates through so repeated letters look handwritten. TrueType hinting is about 68 KB (Regular) and 58 KB (Bold) of the uncompressed glyph data, about 18 KB of each woff2; it only changes rendering on Windows, so it stays.

What the cut removes, none of which the site can show:

- The features no stylesheet turns on: `aalt`, `salt`, `ss01`, `ss02` as features, `frac`, `ordn` and `sups`. The `ss01`/`ss02` glyphs stay, because `calt` uses them. `calt`, `liga` and `kern` stay; turning any of them off changes the rendered text.
- The characters outside Basic Latin, Latin-1 and the common punctuation: `ˆ ˇ ˜ μ † ‡ ‰ ⁄ ₤ ∕ ∙ ∞ ≠ ≤ ≥`. A crawl of all 412 built routes (prerendered, UI and error pages; text nodes, placeholders, input values and generated content) found Joy Elia asked to draw only Basic Latin plus `£ · × è é ’ … ↑ → ↓ ↵ − ⋮ ⏳ ▷ ♥ ✓ °`; of those Joy Elia has no glyph for `è é ↑ → ↓ ↵ ⋮ ⏳ ▷ ♥ ✓`, which fall back as before.

Kept unicode ranges: `U+0020-007E, U+00A0-00FF, U+2013-2014, U+2018-201E, U+2022, U+2026, U+2039-203A, U+20AC, U+2122, U+2212`.

Glyph names stay (`--glyph-names`): without them Chromium on macOS rasterises 1x text differently, though the outlines are the same. With them, text renders pixel-identically to the originals in Chromium and WebKit (a sample of every used character at 11-56 px, 1x and 2x, and full-page shots of Home, State, two UI pages, Glossary, Errors, an error page, Styling and Elements at 1280 and 390 px, light and dark).

Made with fontTools 4.60.1, from this folder:

```sh
for w in Regular Bold; do uvx --from 'fonttools==4.60.1' --with brotli pyftsubset JoyElia-$w.woff2 --unicodes='U+0020-007E,U+00A0-00FF,U+2013-2014,U+2018-201E,U+2022,U+2026,U+2039-203A,U+20AC,U+2122,U+2212' --layout-features='calt,liga,kern' --hinting --glyph-names --name-IDs='*' --name-legacy --name-languages='*' --notdef-glyph --notdef-outline --no-prune-unicode-ranges --flavor=woff2 --output-file=JoyElia-$w-site.woff2; done
```

If text needs one of the removed characters, add its range to `--unicodes` and run the command again.

## Shantell Sans

`ShantellSans-latin-variable.woff2` (79,368 B) ships unchanged. It is a variable font with one axis, `wght` 300-800 (default 300), which the site uses from 400 to 700. Its weight is kerning (`GPOS`, about 29 KB of the woff2), the weight variations (`gvar`, about 21 KB) and 673 glyphs, many of them alternates the default-on `rlig` feature uses.

A subset to the characters the site shows saves 608 B: fontTools writes the kerning back about 2.5 KB larger than this file stores it, which cancels most of what the removed glyphs save. Dropping only the glyph names saves 2.3 KB but changes 1x text in Chromium on macOS. Cutting the weight axis to 400-700 moves its default and rounds every outline.
