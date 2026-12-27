# Emission Codegen Migration

Emitted modules are built as syntax trees and printed by `@markless/yuku`, not
spliced together from authored text. Symbol modules are done: every emitter in
`packages/compiler/src/passes/symbol-modules.ts` prints through
`packages/compiler/src/passes/emit-codegen.ts`, and the string scanners are
deleted. This file holds what is still open, and the rules every stage keeps.

## Open: the server render module (stage 2)

`packages/compiler/src/passes/public-render/` still builds `ssrModuleSource` by
splicing authored spans into a hand-written template (`authored-strip.ts` erases
the types from those spans). It is built from trees that still contain TSUI
nodes, which the printer prints as TSUI syntax, not JavaScript.

It may not start until a documented TSUI-to-TypeScript lowering exists that the
compiler can run before printing, shown by a recorded probe against the installed
release. The other condition, a source map when TSUI is printed, holds since
`@markless/yuku` 0.9.0 (checked 2026-12-24).

Still to settle then: the byte-equality policy for server render output, whose
bytes change once a printer writes them, and whether the compiler should own the
lowering itself if upstream does not provide one.

## Open: frameless adoption (stage 3)

The frameless emitters produce source a person reads, so this waits until the
printer has all three, each shown by a recorded probe:

- authored blank lines are kept (not in 0.9.0)
- a print-width or wrapping control exists
- comments in object literals get conventional placement

Whether frameless and Markless share one emission module is decided then.

## Rules for every stage

1. **Bytes.** `packages/compiler/test/emit-byte-equality.test.ts` pins emitted
   output. A migrated site leaves that snapshot untouched, or its change is an
   explicitly owner-approved re-baseline, which changes goldens and nothing else.
2. **Source maps.** Every printed module carries a source map that names the authored
   file. A null map is a failure, not an absent optional.
3. **No TSUI node reaches the printer.** The tree is checked before printing, and
   emission fails with a compiler diagnostic if one is found.
4. **Rewrites key on reference nodes.** Semantic tables are not re-read after a
   tree is changed: collect the facts first, or analyze again.
5. **Determinism is proven per site.** Each site's test prints its tree twice and
   asserts identical bytes, and asserts that reparsing and reprinting is a
   fixpoint.
6. **Printer options have one owner.** `emit-codegen.ts` states each option, and a
   test asserts the visible effect of each one the compiler depends on, because
   unknown options are silently ignored upstream.
7. **One emission path.** No flag, environment variable or option selects between
   splicing and printing. No other printer is added, and a migrated site changes
   no artifact contract and no choice of which symbols are extracted.
