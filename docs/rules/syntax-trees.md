# Syntax trees keep Yuku's types

A syntax tree keeps the types its parser gives it: Yuku's `Node` and its members, with the TSUI nodes `@markless/yuku` adds. Narrow on `node.type` and let the compiler check each field:

```ts
// wrong: any typo compiles
const name = (node as any).id?.name;
// right
if (node.type === 'FunctionDeclaration') node.id?.name;
```

Before writing a helper over a tree, look for it in Yuku: `walk`, `is`, `unwrap`, scopes, bindings, references, parents, and `isIdentifierName` from `@markless/yuku/yuku/utils`. No own tree walker, no own copy of a helper, and no pattern such as `[A-Za-z_$][\w$]*` for names: it cut `été` at its first letter and the page never updated.
A test of the compiler or bundler passes real parsed source, never a hand-made node or an empty program: such a test can pass without checking anything.
No file is exempt. The loose trees that remain (`AnyNode` in the compiler, `Syntax` in the bundler) are being removed; a change that touches one of their uses types it.
