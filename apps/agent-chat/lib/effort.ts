// The options a model takes beside its name, by T3's rules (ComposerModelEffort.tsx): effort levels, speed and the rest.
import {
	getDescriptorStringValue,
	isReasoningControl,
	replaceDescriptorCurrentValue,
	selectableProviderOptionChoices,
	serviceTierSpeed,
} from '@t3tools/client-runtime/model-traits';
import type { ProviderOptionDescriptor, ProviderOptionSelection } from '@t3tools/contracts';
import {
	buildProviderOptionSelectionsFromDescriptors,
	getProviderOptionDescriptors,
} from '@t3tools/shared/model';

export type ModelOptions = readonly ProviderOptionSelection[];

export interface OptionChoice {
	readonly value: string;
	readonly label: string;
	readonly description: string;
	readonly isDefault: boolean;
	readonly isSelected: boolean;
	/** The one a Tab press reaches. */
	readonly isTabStop: boolean;
	readonly isFast: boolean;
}

export interface OptionGroup {
	readonly id: string;
	readonly label: string;
	/** The chosen one's label; '' while nothing is chosen. */
	readonly current: string;
	readonly choices: readonly OptionChoice[];
}

export interface EffortView {
	readonly heading: string;
	readonly effort: OptionGroup | null;
	readonly others: readonly OptionGroup[];
	readonly speed: OptionGroup | null;
	/** Said after the model's name on its button. */
	readonly suffix: string;
	readonly isFast: boolean;
}

function groupOf(descriptor: ProviderOptionDescriptor, off = 'Off', on = 'On'): OptionGroup {
	const { id, label } = descriptor;
	const value =
		descriptor.type === 'boolean'
			? String(descriptor.currentValue === true)
			: (getDescriptorStringValue(descriptor) ?? '');
	const options =
		descriptor.type === 'select'
			? selectableProviderOptionChoices(descriptor)
			: off === 'Off'
				? [
						{ id: 'true', label: on },
						{ id: 'false', label: off },
					]
				: [
						{ id: 'false', label: off },
						{ id: 'true', label: on },
					];
	const isShown = options.some((option) => option.id === value);
	const choices = options.map((option, index) => ({
		value: option.id,
		label: option.label,
		description: ('description' in option && option.description) || '',
		isDefault: ('isDefault' in option && option.isDefault) === true,
		isSelected: option.id === value,
		isTabStop: isShown ? option.id === value : index === 0,
		isFast:
			descriptor.type === 'boolean'
				? option.id === 'true'
				: serviceTierSpeed(option) !== null,
	}));
	return {
		id,
		label,
		current: choices.find((choice) => choice.isSelected)?.label ?? '',
		choices,
	};
}

export function effortView(
	descriptors: readonly ProviderOptionDescriptor[],
	options: ModelOptions,
): EffortView {
	const now = getProviderOptionDescriptors({
		caps: { optionDescriptors: descriptors },
		selections: options,
	});
	const tier = now.find((each) => each.id === 'serviceTier' && each.type === 'select');
	const fast = now.find((each) => each.id === 'fastMode' && each.type === 'boolean');
	const reasoning = now.find(
		(each) => each !== tier && each !== fast && isReasoningControl(each),
	);
	const effort = reasoning ? groupOf(reasoning) : null;
	const speed = tier ? groupOf(tier) : fast ? groupOf(fast, 'Standard', 'Fast') : null;
	const others = now
		.filter((each) => each !== tier && each !== fast && each !== reasoning)
		.map((each) => groupOf(each));
	const suffix =
		reasoning?.type === 'boolean'
			? `${reasoning.label} ${effort?.current ?? ''}`
			: (effort?.current ?? '');
	return {
		heading: effort?.label ?? (others.length > 0 ? 'Options' : 'Effort'),
		effort,
		others,
		speed,
		suffix,
		isFast: speed?.choices.some((choice) => choice.isSelected && choice.isFast) ?? false,
	};
}

/** The options to send once `id` is set to `value`. */
export function withOptionSet(
	descriptors: readonly ProviderOptionDescriptor[],
	options: ModelOptions,
	id: string,
	value: string,
): ModelOptions {
	const now = getProviderOptionDescriptors({
		caps: { optionDescriptors: descriptors },
		selections: options,
	});
	const target = now.find((each) => each.id === id);
	return (
		buildProviderOptionSelectionsFromDescriptors(
			replaceDescriptorCurrentValue(
				now,
				id,
				target?.type === 'boolean' ? value === 'true' : value,
			),
		) ?? []
	);
}

/** What of `options` another model also takes, so a picked effort outlives a change of model. */
export function optionsFor(
	descriptors: readonly ProviderOptionDescriptor[],
	options: ModelOptions,
): ModelOptions {
	return options.filter(({ id, value }) => {
		const descriptor = descriptors.find((each) => each.id === id);
		if (!descriptor) return false;
		return descriptor.type === 'boolean'
			? typeof value === 'boolean'
			: descriptor.options.some((option) => option.id === value);
	});
}
