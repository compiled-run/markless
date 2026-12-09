# Fonts

| File                                | Face          | Used for                    |
| ----------------------------------- | ------------- | --------------------------- |
| `ShantellSans-latin-variable.woff2` | Shantell Sans | article prose               |
| `Recursive-variable.woff2`          | Recursive     | code                        |
| `JoyElia-*` (not in the repository) | Joy Elia      | headings, navigation, chips |

`OFL-ShantellSans.txt` and `OFL-Recursive.txt` are the licences of the two open faces.

## The brand face

The site uses Joy Elia when its four files (`JoyElia-Regular.woff2`, `JoyElia-Regular.woff`, `JoyElia-Bold.woff2`,
`JoyElia-Bold.woff`) are in this folder, and Shantell Sans everywhere it would otherwise use Joy Elia when they are not.
The build decides once, from which files are here: `website/tooling/brand-font.ts`.

To put the files here, keep them in `~/.markless-private/fonts/joy-elia` (or a folder named by `MARKLESS_PRIVATE_FONTS`)
and run:

```sh
node website/scripts/brand-font.ts
```

It copies them and prints which face the next build uses. Git ignores them here.

On a build machine, set `MARKLESS_PRIVATE_ASSETS_REPO` and `MARKLESS_PRIVATE_ASSETS_TOKEN` to fetch the files.
