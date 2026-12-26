// What the specs-and-rules step-through shows: one real spec, one real pull request that changed code and its spec together, and the files pnpm rules writes from .ruler/.

/** The spec drawer's files, and the one the reader opens, with its real first lines. */
export const SPECS = ['framework-design.md', 'framework/03-state-graph.md', 'framework/07-diagnostics.md', 'router/'];
export const OPENED = { path: 'docs/specs/framework/03-state-graph.md', title: '# State Graph', line: 'Author-facing graph state semantics, async derivation, shared state, …' };

/** A real pull request that changed behavior and its spec in one go (#490). */
export const SAME_PR = { number: '#490', code: 'packages/web/src/fns/shared-start.ts', spec: 'docs/specs/framework/03-state-graph.md' };

/** The source, the command, and the files it writes, each stamped with the source line Ruler writes into it. */
export const SOURCE = '.ruler/AGENTS.md';
export const COMMAND = 'pnpm rules';
export const OUTPUTS = ['AGENTS.md', 'CLAUDE.md'];
export const STAMP = '<!-- Source: .ruler/AGENTS.md -->';

/** One caption per step. */
export const STEPS = [
	'Each file in docs/specs/ says how one part of Markless should behave. Press the yellow drawer to read one.',
	'This pull request changed the code and the spec that describes it, together.',
	'pnpm rules writes AGENTS.md and CLAUDE.md from .ruler/. Each one names the file it came from.',
	'Press ✎ to write on AGENTS.md: the check fails. Edit .ruler/ and run pnpm rules instead: it passes.',
];

export const RAIL = STEPS.map((caption, key) => ({ key, caption, n: String(key + 1) }));
