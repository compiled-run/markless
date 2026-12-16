export {
	InkArea as area,
	InkDescription as description,
	InkError as error,
	InkField as field,
	InkIndicator as indicator,
	InkLabel as label,
	InkRoot as root,
	inkState as state,
} from './ink.tsrx';
export { lastPath, withoutLast } from './ink-stroke.ts';
export type { InkPoint as Point } from './ink-stroke.ts';
export type {
	InkAreaProps as AreaProps,
	InkDescriptionProps as DescriptionProps,
	InkErrorProps as ErrorProps,
	InkFieldProps as FieldProps,
	InkIndicatorProps as IndicatorProps,
	InkLabelProps as LabelProps,
	InkRootProps as RootProps,
} from './ink-types.ts';
