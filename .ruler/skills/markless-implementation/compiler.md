# Compiler Workflow

Read `implementation.md` first. This file is the compiler overlay.

- The compiler implementation is JS/TS on `@markless/yuku` (WebAssembly `parse`, `analyze` and `generate`) with `yuku-css` for `<style>`; OXC/native work is deferred until framework behavior and artifact contracts are proven.
- Treat `@markless/yuku` as the parser boundary and consume its ESTree output directly: no adapter that re-walks or copies the AST. Markless owns compiler diagnostics, source locations, event naming, and Volar mapping.
- Add expected pass artifacts one pass at a time through failing tests; do not hand-write large final artifact JSON before the owning pass exists.
- If a required parser artifact is unavailable, keep Markless tests at the compiler artifact boundary, record the caveat, or ask before dependency work.
- Organize compiler behavior as pass-owned modules with typed, human-readable input and output artifacts. An orchestrator may validate and run the pass graph; an entry file may re-export; neither owns pass semantics.
- Before expanding compiler behavior, inspect the module layout, pass registry, and pass-level tests. If the behavior is concentrated in a large orchestrator, barrel, broad visitor, or shared mutable context, extract the owning pass boundary before adding semantics.
- Report a compiler change with its pass ID, artifacts consumed and produced, owning pass module, and focused artifact fixture or test. End-to-end output is supporting evidence, not a substitute for a pass-boundary test.
- For TSUI syntax, grammar, parser, or authoring semantics, read `docs/specs/framework/01-tsui-host-contract.md`, check the case with `parse` from `@markless/yuku`, and record what was checked.
