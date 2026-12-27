export function foldersTo(path: string): readonly string[] {
	return path.split('/').slice(0, -1);
}
