# Agent notes for the markless.dev docs site

## Styling components

TSUI supports a co-located `<style>` tag inside `.tsui` components, and its
selectors are scoped to the component. Component-specific styles belong there,
not in `styles/global.css`. Reach for `global.css` only for what one component
cannot own: tokens on `:root` or `html`, typography for MDX prose, markup emitted
by tooling, and classes several components share.

A rule whose subject element is rendered by exactly one component belongs in a `<style>` block inside that component's `.tsui` (its rules reach only that component's elements, never another component's, even in the same file), not in `website/styles/global.css` or `brand.css`. The global stylesheets keep only what one component cannot own: tokens on `:root`/`html`, typography for MDX prose, markup emitted by tooling or generated playground modules, and classes several components share. Before adding a global rule, name the file that renders its subject; if there is one, put the rule there.

A live demo on a page is a textbook column (built on
`components/figures/ink/margin-notes.tsui`) or an ink figure in
`components/figures/<page>/` (see README "Visuals"). `PreviewCard` is being
retired, so don't copy it. Global tokens (`var(--ink)`, `var(--step--1)`, the
space scale) resolve inside scoped styles as usual.

Inside a scoped `<style>`, prefer the simplest selectors that work: bare
elements (`p`, `button img`, `article > div`) and short single-purpose classes
(`.photo`, `.hot`). Scoping is what makes them safe, and it keeps the styles
modular and readable. Owner preference, stated 2026-08-19. Two cautions: a
class name that also exists in `global.css` still receives those global rules
(scoping fences your selectors in, not global ones out), and prose-column
globals (`.prose h3` and friends) can still reach elements inside a component,
so reset what they set when it shows.

## Anatomy figures

"Follow the wire" figures in `components/figures/` (pen-and-ink drawings of a shop page wired to its state, like the State page's) follow the `markless-anatomy` skill (`.ruler/skills/markless-anatomy/SKILL.md`).

## Demo code panels

When a demo renders a code panel that claims to be a `.tsui` file (the front
page's `mug-card.tsui`, for instance), the panel shows the smallest honest
version of that file. The demo component's own `<style>` tag is deliberately
omitted from the displayed code: the panel teaches the feature under
discussion, not the demo's cosmetics. Keep displayed code truthful about
behaviour (every line shown must do what it says), but do not
show the styling machinery.

## Bold in prose

Bold at most one phrase per section, and only the one a skimming reader needs. Bold also names a control the reader is told to press. Never bold several phrases in one paragraph; if the points are separate, write a list.

## Error codes in prose

Say what stops the build in plain words and link those words to the error's page (`/errors/<CODE>`). Do not print the code in a sentence: it is a name to search for, not something to read. A playground step may still name it in `fails`.

## Collapsible notes carry the technical depth

The main path of a page stays plain. A closed `<Collapsible>` is where the mechanism goes, for the reader who wants it. The model is the note on the State page, "How is this different from setters and signals?".

- The title is the specific question it answers, never "How do existing tools handle this?".
- Say how the familiar approach works and why it needs what it needs (a setter re-runs the component; a signal records reads at run time, hence `.value`).
- Say what Markless does instead, mechanically and in its real terms (compile time, graph nodes, subscriptions), checked against the code or a how-it-works page, not guessed.
- End with a link to the how-it-works page that goes deeper.
- Other tools may be named here and only here.
