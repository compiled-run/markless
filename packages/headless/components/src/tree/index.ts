export {
	TreeItem as item,
	TreeItemContent as itemcontent,
	TreeItemIndicator as itemindicator,
	TreeItemLabel as itemlabel,
	TreeItemTrigger as itemtrigger,
	TreeLabel as label,
	TreeRoot as root,
	// One node's instance, for a consumer whose own part sits inside a node.
	treeItemState as itemstate,
	treeState as state,
} from './tree.tsrx';
export type {
	TreeItemContentProps as ItemContentProps,
	TreeItemIndicatorProps as ItemIndicatorProps,
	TreeItemLabelProps as ItemLabelProps,
	TreeItemProps as ItemProps,
	TreeItemTriggerProps as ItemTriggerProps,
	TreeLabelProps as LabelProps,
	TreeRootProps as RootProps,
} from './tree-types.ts';
