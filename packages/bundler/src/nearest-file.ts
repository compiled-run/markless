import { isMarklessSourceFile } from '@markless/compiler/source-files';
import { basename, dirname, join, relative, resolve } from 'pathe';

/** Lists the files below a folder that Vite glob patterns name, by their path from there. */
export type ListFiles = (folder: string, patterns: readonly string[]) => Promise<string[]>;

const SCRIPT = /\.(?:tsui|[cm]?[jt]s|[jt]sx)$/;
const ENDING = /\.\w+$/;

/**
 * The import that most likely was meant by one that leads to no file: a file whose name is spelled nearly the same,
 * and of those the one whose path from the importer is. Lists the project's files, so only a failed import pays for it.
 */
export async function nearestImport(
	listFiles: ListFiles,
	importer: string,
	written: string,
	root: string | undefined,
): Promise<string | undefined> {
	const ending = ENDING.exec(basename(written))?.[0];
	const name = withoutEnding(basename(written)).toLowerCase();
	let nearest: { readonly specifier: string; readonly rank: readonly number[] } | undefined;
	for (const file of await projectFiles(listFiles, importer, written, root)) {
		if (file === importer || !(SCRIPT.test(file) || (ending && file.endsWith(ending)))) continue;
		const apart = editDistance(name, withoutEnding(basename(file)).toLowerCase());
		if (apart > Math.floor(name.length / 3)) continue;
		const path = relative(dirname(importer), file);
		const specifier = path.startsWith('.') ? path : `./${path}`;
		const rank = [
			apart,
			editDistance(withoutEnding(written), withoutEnding(specifier)),
			(ending ? file.endsWith(ending) : isMarklessSourceFile(file)) ? 0 : 1,
		];
		if (!nearest || before(rank, nearest.rank)) nearest = { specifier, rank };
	}
	return nearest?.specifier;
}

async function projectFiles(
	listFiles: ListFiles,
	importer: string,
	written: string,
	root: string | undefined,
): Promise<Set<string>> {
	const own = dirname(importer);
	const project = root ?? own;
	const near = [dirname(resolve(own, written)), own];
	// A glob walks everything below its folder, so one above the project could take minutes.
	const outside = near.filter((folder) => !isBelow(folder, project) && !isBelow(project, folder));
	const listed = await Promise.all(
		[...new Set([...outside, project])].map(async (folder) =>
			(await listFiles(folder, ['/**'])).map((file) => join(folder, file)),
		),
	);
	return new Set(listed.flat());
}

/** Whether a path is the folder or lies below it. */
function isBelow(path: string, folder: string): boolean {
	const from = relative(folder, path);
	return from !== '..' && !from.startsWith('../');
}

const withoutEnding = (path: string) => path.replace(ENDING, '');

function before(left: readonly number[], right: readonly number[]): boolean {
	const at = left.findIndex((value, index) => value !== right[index]);
	return at !== -1 && left[at]! < right[at]!;
}

/** Letters to add, drop, change or swap with their neighbour to turn one word into the other. */
function editDistance(left: string, right: string): number {
	const rows = [Array.from({ length: right.length + 1 }, (_, index) => index)];
	for (let i = 1; i <= left.length; i++) {
		const row = [i];
		for (let j = 1; j <= right.length; j++) {
			const same = left[i - 1] === right[j - 1] ? 0 : 1;
			row[j] = Math.min(rows[i - 1]![j]! + 1, row[j - 1]! + 1, rows[i - 1]![j - 1]! + same);
			if (i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1])
				row[j] = Math.min(row[j]!, rows[i - 2]![j - 2]! + 1);
		}
		rows.push(row);
	}
	return rows[left.length]![right.length]!;
}
