export {
	FileUploadDropArea as droparea,
	FileUploadField as field,
	FileUploadItem as item,
	FileUploadItemClose as itemclose,
	FileUploadItemLabel as itemlabel,
	FileUploadLabel as label,
	FileUploadRoot as root,
	FileUploadTrigger as trigger,
	// One row's instance, for a consumer whose own part sits inside an item.
	fileuploadItemState as itemstate,
	fileuploadState as state,
} from './fileupload.tsrx';
export type {
	FileRecord,
	FileUploadDropAreaProps as DropAreaProps,
	FileUploadFieldProps as FieldProps,
	FileUploadItemCloseProps as ItemCloseProps,
	FileUploadItemLabelProps as ItemLabelProps,
	FileUploadItemProps as ItemProps,
	FileUploadLabelProps as LabelProps,
	FileUploadRootProps as RootProps,
	FileUploadTriggerProps as TriggerProps,
} from './fileupload-types.ts';
