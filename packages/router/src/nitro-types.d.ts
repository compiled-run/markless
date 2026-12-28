// Nitro is this package's dependency, which pnpm keeps out of an app's reach: `#nitro` is found from here, so an app's API files need not find it.

declare module 'nitro' {
	export * from '#nitro';
}
declare module 'nitro/app' {
	export * from '#nitro/app';
}
declare module 'nitro/cache' {
	export * from '#nitro/cache';
}
declare module 'nitro/config' {
	export * from '#nitro/config';
}
declare module 'nitro/context' {
	export * from '#nitro/context';
}
declare module 'nitro/database' {
	export * from '#nitro/database';
}
declare module 'nitro/h3' {
	export * from '#nitro/h3';
}
declare module 'nitro/kv' {
	export * from '#nitro/kv';
}
declare module 'nitro/meta' {
	export * from '#nitro/meta';
}
declare module 'nitro/runtime-config' {
	export * from '#nitro/runtime-config';
}
declare module 'nitro/services' {
	export * from '#nitro/services';
}
declare module 'nitro/storage' {
	export * from '#nitro/storage';
}
declare module 'nitro/task' {
	export * from '#nitro/task';
}
declare module 'nitro/types' {
	export * from '#nitro/types';
}
