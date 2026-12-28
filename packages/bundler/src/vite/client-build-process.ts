// Child process entry: builds one app's client environment, then writes what the later environments read.
import { readFileSync, writeFileSync } from 'node:fs';
import type { Plugin, ViteBuilder } from 'vite';
import { leaveMixedVersionsToTheParent } from '../mixed-versions.ts';
import type { ClientBuildHandoff } from '../types.ts';
import {
	CLIENT_CONFIG_MISMATCH_EXIT,
	clientBuildFailureReason,
	configDifferences,
	configFingerprint,
	MARKLESS_VITE_PLUGIN_NAME,
	parseInlineConfig,
	reportClientBuildProgress,
	type ClientBuildRequest,
} from './separate-client-build.ts';

type ClientBuildPlugin = Plugin & {
	api: { buildClientOnly(builder: ViteBuilder): Promise<ClientBuildHandoff> };
};

reportClientBuildProgress();
leaveMixedVersionsToTheParent();
const request = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as ClientBuildRequest;
try {
	const { createBuilder } = (await import(request.vite)) as typeof import('vite');
	const builder = await createBuilder(parseInlineConfig(request.inlineConfig), null);
	const fingerprint = configFingerprint(builder.config);
	if (fingerprint !== request.configFingerprint) {
		const differs = configDifferences(request.configFingerprint, fingerprint);
		writeFileSync(request.handoffFile, JSON.stringify(differs));
		process.exit(CLIENT_CONFIG_MISMATCH_EXIT);
	}
	const plugin = builder.config.plugins.find(
		(candidate) => candidate.name === MARKLESS_VITE_PLUGIN_NAME,
	) as ClientBuildPlugin | undefined;
	if (!plugin)
		throw new Error(`${MARKLESS_VITE_PLUGIN_NAME} is missing from the reloaded config.`);
	writeFileSync(request.handoffFile, JSON.stringify(await plugin.api.buildClientOnly(builder)));
	process.exit(0);
} catch (error) {
	console.error(error);
	writeFileSync(request.handoffFile, JSON.stringify(clientBuildFailureReason(error)));
	process.exit(1);
}
