export {
	TagListDescription as description,
	TagListError as error,
	TagListField as field,
	TagListInput as input,
	TagListItem as item,
	TagListItemClose as itemclose,
	TagListItemInput as iteminput,
	TagListItemLabel as itemlabel,
	TagListLabel as label,
	TagListRoot as root,
	// One tag's instance, for a consumer whose own part sits inside an item.
	taglistItemState as itemstate,
	taglistState as state,
} from './taglist.tsrx';
export type {
	TagListDescriptionProps as DescriptionProps,
	TagListErrorProps as ErrorProps,
	TagListFieldProps as FieldProps,
	TagListInputProps as InputProps,
	TagListItemCloseProps as ItemCloseProps,
	TagListItemInputProps as ItemInputProps,
	TagListItemLabelProps as ItemLabelProps,
	TagListItemProps as ItemProps,
	TagListLabelProps as LabelProps,
	TagListRootProps as RootProps,
} from './taglist-types.ts';
