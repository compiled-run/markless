import type { NodeOfType, NodeType } from '@markless/yuku/yuku';
import { findAll, parseModule } from '../src/js-ast.ts';

/** The nodes of one type in a module, in source order. */
export const parsedNodes = <T extends NodeType>(source: string, type: T): NodeOfType<T>[] =>
	findAll(parseModule(source, 'src/App.tsui'), type) as NodeOfType<T>[];
