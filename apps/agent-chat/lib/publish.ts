// Putting a folder's repository on a git host. After T3 Code's PublishRepositoryDialog (MIT).
import type { SourceControlCloneProtocol, SourceControlProviderKind, SourceControlRepositoryVisibility } from '@t3tools/contracts';
import { gitCommandErrorDetail, thrownErrorMessage } from '@t3tools/client-runtime/errors';
import { isSourceControlProviderOffered } from '@t3tools/client-runtime/operations';
import { sourceControlClients } from '@t3tools/client-runtime/source-control-clients';
import { isAtomCommandInterrupted, runAtomCommand, squashAtomCommandFailure } from '@t3tools/client-runtime/state/runtime';
import * as Option from 'effect/Option';
import { connectedClient, readFresh, readKnown, threadFolder } from './t3-client.ts';

export interface HostChoice {
	readonly kind: SourceControlProviderKind;
	readonly label: string;
	/** Why nothing can be published there yet; '' when it can. */
	readonly missing: string;
	readonly account: string;
	readonly host: string;
	readonly example: string;
}

export interface PublishOrder {
	readonly kind: SourceControlProviderKind;
	readonly repository: string;
	readonly visibility: SourceControlRepositoryVisibility;
	readonly remote: string;
	readonly protocol: SourceControlCloneProtocol;
}

export interface Published {
	readonly title: string;
	readonly note: string;
	readonly name: string;
	readonly url: string;
}

/** `isKnownEnough`: what the server said before will do. */
export async function publishHosts(origin: string, isKnownEnough: boolean): Promise<readonly HostChoice[]> {
	const { registry, environmentId, server, sourceControl } = await connectedClient(origin);
	const discovery = sourceControl.discovery({ environmentId, input: {} });
	const found = await (isKnownEnough ? readKnown(registry, discovery) : readFresh(registry, discovery));
	const offered = registry.get(server.configValueAtom(environmentId))?.settings.offeredSourceControlProviders;
	return sourceControlClients.definitions
		.filter((each) => isSourceControlProviderOffered(offered, each.kind))
		.map((each): HostChoice => {
			const provider = found.sourceControlProviders.find((one) => one.kind === each.kind);
			const missing = !provider
				? 'This host could not be checked on the server.'
				: provider.status !== 'available'
					? provider.installHint
					: provider.auth.status === 'unauthenticated'
						? Option.getOrElse(provider.auth.detail, () => `${provider.label} is not signed in on the server.`)
						: '';
			return {
				kind: each.kind,
				label: each.pickerLabel,
				missing,
				account: provider ? (Option.getOrNull(provider.auth.account) ?? '') : '',
				host: each.publishHost(provider ? Option.getOrNull(provider.auth.host) : null) ?? '',
				example: each.repositoryPathHint,
			};
		})
		.sort((a, b) => Number(a.missing !== '') - Number(b.missing !== '') || a.label.localeCompare(b.label));
}

export async function publishRepository(origin: string, threadId: string, order: PublishOrder): Promise<{ readonly published: Published | null; readonly error: string }> {
	const { registry, environmentId, sourceControl, gitActions } = await connectedClient(origin);
	const cwd = threadFolder(origin, environmentId, threadId);
	if (cwd === null) return { published: null, error: 'This thread has no folder yet.' };
	const result = await gitActions.track(registry, { environmentId, cwd }, { operation: 'publish_repository', label: 'Publishing repository' }, () =>
		runAtomCommand(
			registry,
			sourceControl.publishRepository,
			{ environmentId, input: { cwd, provider: order.kind, repository: order.repository.trim(), visibility: order.visibility, remoteName: order.remote.trim() || 'origin', protocol: order.protocol } },
			{ reportFailure: false },
		),
	);
	if (result._tag !== 'Success') {
		if (isAtomCommandInterrupted(result)) return { published: null, error: '' };
		const error = squashAtomCommandFailure(result);
		return { published: null, error: gitCommandErrorDetail(error) ?? thrownErrorMessage(error) ?? 'An error occurred.' };
	}
	const { status, branch, remoteName, repository } = result.value;
	const label = sourceControlClients.get(repository.provider).pickerLabel;
	return {
		error: '',
		published: {
			title: status === 'pushed' ? 'Repository published' : 'Repository created',
			note: status === 'pushed' ? `${branch} is now live on ${label}.` : `Remote "${remoteName}" is set up. Make a commit and push it to share your code.`,
			name: repository.nameWithOwner,
			url: repository.url,
		},
	};
}
