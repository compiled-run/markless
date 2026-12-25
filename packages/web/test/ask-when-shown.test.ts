import { expect, test } from 'vitest';
import { createRuntimeGraph } from '@markless/runtime';
import { createAsyncPlane } from '@markless/runtime/graph-async-load';
import * as asyncRefresh from '@markless/runtime/graph-async-refresh';
import { marklessAskAgainWhenShown } from '../src/fns/ask-when-shown.ts';
import { runRecipe, writerRuns } from '../src/resume-return-reask.ts';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function values(...ids: string[]) {
	const runs = new Map(ids.map((id) => [id, [] as Array<(value: unknown) => void>]));
	const graph = createRuntimeGraph({
		async: (internals, asyncComputed) => createAsyncPlane(internals, asyncComputed, () => asyncRefresh),
		cells: [],
		asyncComputed: ids.map((graphNodeId) => ({
			graphNodeId,
			dependencies: [],
			key: () => 'same',
			run: () => new Promise((resolve) => runs.get(graphNodeId)!.push(resolve)),
		})),
	});
	const plane = graph.asyncPlane!()!;
	const show = (id: string) => graph.read(id, ['status']);
	const land = async (id: string, value: unknown) => {
		runs.get(id)!.at(-1)!(value);
		await tick();
	};
	const saved = (...shown: string[]) =>
		void plane.refreshAfterWrite(new Map(shown.map((id) => [id, plane.nodes.get(id)!.version])));
	const ran = (id: string) => runs.get(id)!.length;
	return { graph, plane, show, land, saved, ran };
}

test('a save leaves a value nobody shows to run once, the next time something shows it', async () => {
	const { graph, show, land, saved, ran } = values('hidden', 'shown');
	marklessAskAgainWhenShown(graph);
	marklessAskAgainWhenShown(graph);
	for (const id of ['hidden', 'shown']) {
		show(id);
		await land(id, 'before');
	}
	saved('shown');
	await tick();
	expect([ran('shown'), ran('hidden')]).toEqual([2, 1]);
	show('hidden');
	await land('hidden', 'after');
	show('hidden');
	expect(ran('hidden')).toBe(2);
	expect(graph.read('hidden', ['value'])).toBe('after');
});

test('a value never shown is not asked by a save', async () => {
	const { graph, saved, ran } = values('hidden');
	marklessAskAgainWhenShown(graph);
	saved();
	await tick();
	expect(ran('hidden')).toBe(0);
});

test('a hidden run that left before the save starts over, so its old answer never lands', async () => {
	const { graph, plane, show, saved, land } = values('hidden');
	marklessAskAgainWhenShown(graph);
	show('hidden');
	const { version } = plane.nodes.get('hidden')!;
	saved();
	expect(plane.nodes.get('hidden')!.version).toBeGreaterThan(version);
	await land('hidden', 'after');
	expect(graph.read('hidden', ['value'])).toBe('after');
});

test('a value hidden while its save was out gives the mark back without being asked', async () => {
	const { graph, plane, show, land, saved, ran } = values('hidden');
	marklessAskAgainWhenShown(graph);
	show('hidden');
	await land('hidden', 'before');
	plane.markEntry('hidden', true);
	saved();
	plane.endEntry('hidden', 'saved');
	await tick();
	expect(plane.nodes.get('hidden')!.snapshot.status).toBe('fulfilled');
	expect(ran('hidden')).toBe(1);
});

test('a value whose own run sends a write is not asked again by a save', async () => {
	const { graph, plane, show, land, saved, ran } = values('writer');
	marklessAskAgainWhenShown(graph);
	show('writer');
	await land('writer', 'before');
	const node = plane.nodes.get('writer')!;
	writerRuns.add(node);
	saved();
	show('writer');
	expect(ran('writer')).toBe(1);
	// The start of a run that sends nothing makes it a reader again.
	runRecipe(node, () => undefined);
	saved();
	show('writer');
	expect(ran('writer')).toBe(2);
});
