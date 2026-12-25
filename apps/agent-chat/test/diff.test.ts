import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diffFiles, lineTotals, matchesPatch, parsePatch, shortCount } from '../lib/diff-patch.ts';
import { buildDiffReviewComment, commentLabel, commentRecord, relocateDiffReviewComment, withComments } from '../lib/line-comments.ts';
import { foldAll } from '../lib/diff-session.ts';
import { baseRefChoices } from '../lib/base-refs.ts';
import { folderKeys, rowsInView, shownRows, treeKey, treeRows } from '../lib/file-tree.ts';
import { clampWidth, filesLimits, filesWidth, panelLimits, widthByKey } from '../lib/panel-width.ts';
import { parsePicked, withPick } from '../lib/picked-comparison.ts';

const PATCH = `diff --git a/src/store.ts b/src/store.ts
index 1111111..2222222 100644
--- a/src/store.ts
+++ b/src/store.ts
@@ -10,4 +10,5 @@ export function load() {
 const a = 1;
-const b = 2;
+const b = 3;
+const c = 4;
 return a;
 }
diff --git a/README.md b/README.md
new file mode 100644
index 0000000..3333333
--- /dev/null
+++ b/README.md
@@ -0,0 +1,1 @@
+# Hello
`;

function files(patch = PATCH) {
	const parsed = parsePatch(patch, 'test');
	assert.ok(parsed?.kind === 'files');
	return diffFiles(parsed.files);
}

test('a patch becomes its files, with the lines added and removed', () => {
	const shown = files();
	assert.deepEqual(shown.map((file) => file.path), ['src/store.ts', 'README.md']);
	assert.deepEqual(lineTotals(shown.map((file) => file.diff)), { additions: 3, deletions: 1 });
	assert.equal(parsePatch('  \n', 'test'), null);
});

test('a file keeps its key and gets a new version when its lines change', () => {
	const before = files();
	const after = files(PATCH.replace('+const c = 4;', '+const c = 5;'));
	assert.deepEqual(after.map((file) => file.key), before.map((file) => file.key));
	assert.notEqual(after[0]!.version, before[0]!.version);
	assert.equal(after[1]!.version, before[1]!.version);
});

test('whole files open the gaps of a patch only while they are the ones it was made from', () => {
	const [store] = files();
	const head = Array.from({ length: 9 }, (_, index) => `line ${index + 1}\n`).join('');
	const old = `${head}const a = 1;\nconst b = 2;\nreturn a;\n}\n`;
	const now = `${head}const a = 1;\nconst b = 3;\nconst c = 4;\nreturn a;\n}\n`;
	assert.equal(matchesPatch(store!.diff, old, now), true);
	assert.equal(matchesPatch(store!.diff, old, now.replace('c = 4', 'c = 9')), false);
	assert.equal(matchesPatch(store!.diff, old, `${now}more\n`), false);
});

function commentOn(patch = PATCH) {
	const [store] = files(patch);
	return buildDiffReviewComment({ id: 'one', sectionId: 'unstaged', sectionTitle: 'Uncommitted', filePath: store!.path, fileDiff: store!.diff, range: { start: 11, side: 'additions', end: 12, endSide: 'additions' }, text: ' Why four? ' });
}

test('a comment quotes the lines it is on and travels as T3 sends it', () => {
	const comment = commentOn()!;
	assert.equal(commentLabel(comment), 'store.ts L11 to L12');
	assert.equal(comment.text, 'Why four?');
	assert.match(comment.diff, /\+const b = 3;\n\+const c = 4;/);
	const record = commentRecord(comment);
	assert.equal(record.kind, 'review-comment');
	const text = withComments('Please look', [comment]);
	assert.ok(text.includes(record.contextId));
	assert.ok(text.endsWith('\n\nPlease look'));
});

test('a comment follows its lines when the file moves them, and is gone with them', () => {
	const comment = commentOn()!;
	const moved = files(PATCH.replace('@@ -10,4 +10,5 @@', '@@ -30,4 +30,5 @@'))[0]!;
	assert.equal(relocateDiffReviewComment(moved.diff, comment)?.rangeLabel, '+31 to +32');
	const gone = files(PATCH.replace('+const c = 4;', '+const d = 5;'))[0]!;
	assert.equal(relocateDiffReviewComment(gone.diff, comment), null);
});

test('folding all files folds the open ones first, then opens them all', () => {
	const shown = files();
	const some = foldAll(shown, new Set([shown[0]!.key]));
	assert.equal(some.size, 2);
	assert.equal(foldAll(shown, some).size, 0);
});

test('a branch that is also on the remote is listed once for each', () => {
	const ref = (name: string, remoteName?: string) => ({ name, current: false, isDefault: false, worktreePath: null, ...(remoteName ? { isRemote: true, remoteName } : {}) });
	assert.deepEqual(baseRefChoices([ref('main')], [ref('origin/main', 'origin'), ref('origin/next', 'origin')]).map(({ label, note }) => [label, note]), [['main', ''], ['origin/main', 'Remote'], ['origin/next', 'Remote only']]);
});

test('large counts are short', () => {
	assert.deepEqual([999, 1234, 34_500, 2_300_000].map(shortCount), ['999', '1.2k', '35k', '2.3m']);
});

test('a pick is kept for its thread, and only a general one becomes the usual', () => {
	const first = withPick(parsePicked(null), 'a', 'unstaged', '');
	const second = withPick(first, 'b', 'turn:1', 'main');
	assert.deepEqual(parsePicked(JSON.stringify(second)), { scopes: { a: 'unstaged', b: 'turn:1' }, baseRefs: { a: '', b: 'main' }, usual: 'unstaged' });
	assert.equal(parsePicked('{broken').usual, 'branch');
});

test('files become folders in the order of their first file, with single folders on one row', () => {
	const rows = treeRows(
		['docs', 'src/lib/deep/a.ts', 'src/lib/deep/b.ts', 'README.md', 'src/lib/deep/more/c.ts'].map((path) => {
			const cut = path.lastIndexOf('/');
			return { key: path, name: path.slice(cut + 1), folder: cut < 0 ? '' : path.slice(0, cut), status: 'modified' as const };
		}),
	);
	assert.deepEqual(rows.map((row) => row.name), ['docs', 'src/lib/deep', 'README.md']);
	assert.deepEqual(rows[1]?.rows.map((row) => row.name), ['a.ts', 'b.ts', 'more']);
	assert.deepEqual(folderKeys(rows), ['src/lib/deep/', 'src/lib/deep/more/']);
	assert.deepEqual(treeRows([]), []);

	const shown = shownRows(rows, ['src/lib/deep/more/']);
	assert.deepEqual(shown.map((row) => `${row.level} ${row.name} ${row.position}/${row.siblings}`), ['1 docs 1/3', '1 src/lib/deep 2/3', '2 a.ts 1/3', '2 b.ts 2/3', '2 more 3/3', '1 README.md 3/3']);
	assert.deepEqual(treeKey(shown, 1, 'ArrowRight'), { to: 2 });
	assert.deepEqual(treeKey(shown, 3, 'ArrowLeft'), { to: 1 });
	assert.equal(treeKey(shown, 1, 'ArrowLeft'), 'toggle');
	assert.equal(treeKey(shown, 4, 'ArrowRight'), 'toggle');
	assert.equal(treeKey(shown, 2, 'ArrowRight'), null);
	assert.deepEqual(treeKey(shown, 5, 'ArrowDown'), { to: 5 });
	assert.equal(treeKey(shown, 0, 'Tab'), null);
	assert.equal(treeKey([], 0, 'Enter'), null);
	assert.deepEqual(rowsInView(shown, 0, 48).length, 6);
});

test('a long list draws only the rows near the view', () => {
	const many = shownRows(treeRows(Array.from({ length: 10_000 }, (_, i) => ({ key: `${i}`, name: `${i}.ts`, folder: `f${i % 50}`, status: 'added' as const }))), []);
	assert.equal(many.length, 10_050);
	const drawn = rowsInView(many, 24_000, 480);
	assert.equal(drawn.length, 44);
	assert.equal(drawn[0]?.at, 988);
});

test('the panel and its file list leave room for what is beside them', () => {
	assert.deepEqual(panelLimits(1244, 1500), { min: 360, max: 884 });
	assert.deepEqual(panelLimits(1400, 1000), { min: 360, max: 700 });
	assert.deepEqual(panelLimits(500, 700), { min: 360, max: 360 });
	assert.equal(filesWidth(540), 216);
	assert.equal(filesWidth(1000), 256);
	assert.deepEqual(filesLimits(540), { min: 160, max: 284 });
	assert.deepEqual(filesLimits(360), { min: 160, max: 160 });
	assert.equal(clampWidth(900.4, { min: 360, max: 884 }), 884);
	assert.equal(widthByKey('ArrowLeft', 500, { min: 360, max: 884 }), 516);
	assert.equal(widthByKey('Enter', 500, { min: 360, max: 884 }), null);
});
