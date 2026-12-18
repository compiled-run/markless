import { defineHandler } from 'nitro';
import {
	__marklessAnswerInPlace,
	__marklessCreateHttpContext,
	__marklessRefuseCrossSiteWrite,
} from '../../index.ts';
import {
	CHANGES_VIEWER_HEADER,
	followingChanges,
	heard,
	writeRunning,
	type ChangeReport,
	type TouchedTokens,
} from '../../changes.ts';
import {
	dataTokens,
	recordingFor,
	recordInto,
	type DataFacts,
	type DataRecording,
} from '../../data-names.ts';

export type RequestFileHandler = (http: ReturnType<typeof __marklessCreateHttpContext>) => unknown;
export type RequestFileEvent = Parameters<typeof __marklessCreateHttpContext>[0];

export const runRequestFile = (handler: RequestFileHandler, event: RequestFileEvent) =>
	handler(__marklessCreateHttpContext(event));

const requestOf = (event: RequestFileEvent) => (event as { readonly req?: Request }).req;

/** A middleware/ file's default export, as the handler Nitro runs. */
export function middlewareHandler(handler: RequestFileHandler) {
	return defineHandler((event) => {
		const request = requestOf(event);
		const recording = request && recordingFor(request, followingChanges());
		return recording ? recordInto(recording, () => runRequestFile(handler, event)) : runRequestFile(handler, event);
	});
}

/** The build's data facts and the file they are read for. */
export type FileDataFacts = { readonly facts: DataFacts | undefined; readonly file: string };

/** What the build proved of a file's writes: the in-process state it can reach; absent when it reaches data that cannot say. */
export function writeNames(data: FileDataFacts | undefined): readonly string[] | undefined {
	return data?.facts?.writes[data.file];
}

/** An api/ file's default export, as the route Nitro runs: a browser's write from another site is refused first. */
export function endpointHandler(
	handler: RequestFileHandler,
	answer: (event: RequestFileEvent) => unknown = (event) => runRequestFile(handler, event),
	data?: FileDataFacts,
) {
	const names = writeNames(data);
	return defineHandler(async (event) => {
		const refused = __marklessRefuseCrossSiteWrite(event);
		if (refused) return refused;
		const request = requestOf(event);
		const recording = request && recordingFor(request, names !== undefined && followingChanges());
		const ended = request && !READS.has(request.method) ? writeRunning() : undefined;
		try {
			const answered = await (recording ? recordInto(recording, () => answer(event)) : answer(event));
			reportWrite(event, answered, data, recording, ended);
			return __marklessAnswerInPlace(event, answered);
		} catch (error) {
			ended?.();
			throw error;
		}
	});
}

const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The tokens of every name a write touched, when the build listed it and every call it made said what it wrote. */
export async function touchedTokens(
	names: readonly string[] | undefined,
	recording: DataRecording | undefined,
): Promise<TouchedTokens | undefined> {
	if (!names || !recording || recording.writesUnknown) return undefined;
	return dataTokens([...names, ...recording.writes]);
}

/** What a finished write tells the hub: the tokens it touched, and for the server's own check its file and names. */
export async function writeReport(
	data: FileDataFacts | undefined,
	recording: DataRecording | undefined,
): Promise<Pick<ChangeReport, 'touched' | 'write'>> {
	const names = writeNames(data);
	const touched = await touchedTokens(names, recording).catch(() => undefined);
	if (!data?.facts) return touched ? { touched } : {};
	const known = names && recording && !recording.writesUnknown;
	return {
		...(touched && { touched }),
		write: { file: data.file, names: known ? [...names, ...recording.writes] : 'unknown' },
	};
}

// A write an api/ route answered below 400 changed the app's data, so open pages ask again for what they show.
function reportWrite(
	event: RequestFileEvent,
	answered: unknown,
	data: FileDataFacts | undefined,
	recording: DataRecording | undefined,
	ended: (() => void) | undefined,
): void {
	const request = requestOf(event);
	if (!request || READS.has(request.method)) return;
	const status = (answered as { readonly status?: unknown } | null)?.status;
	const code = typeof status === 'number' ? status : ((event as { readonly res?: { readonly status?: number } }).res?.status ?? 200);
	if (code >= 400) return ended?.();
	const viewer = request.headers.get(CHANGES_VIEWER_HEADER);
	const report = (described: Pick<ChangeReport, 'touched' | 'write'>) => heard({ ...(viewer && { viewer }), ...described });
	if (!data?.facts) {
		report({});
		return ended?.();
	}
	void writeReport(data, recording).then(report).finally(ended);
}
