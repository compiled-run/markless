/** A host's repository is named `owner/name`. */
export function isRepositoryPath(path: string): boolean {
	const [owner = '', ...rest] = path.trim().split('/');
	return owner.trim() !== '' && rest.join('/').trim() !== '';
}
