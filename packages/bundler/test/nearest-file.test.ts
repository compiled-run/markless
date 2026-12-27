import { expect, test } from 'vitest';
import { nearestImport } from '../src/nearest-file.ts';

/** Lists from a fixed set of files, noting each folder it was asked to walk. */
function lister(files: readonly string[]) {
	const walked: string[] = [];
	const listFiles = async (folder: string) => {
		walked.push(folder);
		return files.flatMap((file) =>
			file.startsWith(`${folder}/`) ? [file.slice(folder.length + 1)] : [],
		);
	};
	return { walked, listFiles };
}

const files = ['/work/app/components/Card.tsui', '/work/kit/src/Badge.tsui', '/work/Card.tsui'];

test('a wrong path that points above the project never walks the folder above it', async () => {
	const { walked, listFiles } = lister(files);
	const near = await nearestImport(listFiles, '/work/app/pages/a.tsui', '../../Crad.tsui', '/work/app');
	expect(walked).toEqual(['/work/app']);
	expect(near).toBe('../components/Card.tsui');
});

test('a wrong path into a folder beside the project is looked for there too', async () => {
	const { walked, listFiles } = lister(files);
	const near = await nearestImport(
		listFiles,
		'/work/app/pages/a.tsui',
		'../../kit/src/Bagde.tsui',
		'/work/app',
	);
	expect(walked).toEqual(['/work/kit/src', '/work/app']);
	expect(near).toBe('../../kit/src/Badge.tsui');
});
