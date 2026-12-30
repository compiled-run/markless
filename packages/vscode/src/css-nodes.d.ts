// The syntax tree of vscode-css-languageservice, which it ships without types.
declare module 'vscode-css-languageservice/lib/esm/parser/cssNodes.js' {
	export type Node = {
		readonly type: number;
		readonly offset: number;
		readonly end: number;
		readonly parent: Node | null;
		getText(): string;
		accept(visit: (node: Node) => boolean): void;
	};
	export const NodeType: {
		readonly ClassSelector: number;
		readonly CustomPropertyDeclaration: number;
		readonly Declaration: number;
		readonly Declarations: number;
		readonly Identifier: number;
		readonly Ruleset: number;
		readonly Term: number;
	};
	export function getNodeAtOffset(node: Node, offset: number): Node | null;
}
