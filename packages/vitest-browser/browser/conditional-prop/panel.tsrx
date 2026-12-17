import { computed, state } from '@markless/core';
import Chip from './chip.tsrx';

export default function Panel({ v, item }: { readonly v: string | null; readonly item: { readonly v: string | null } }) @{
	const fixed: string | null = 'primary';
	const name = 'btn';
	let own = state({ v: 'primary' as string | null });
	const inverse = computed(() => (own.v === null ? 'primary' : null));
	let rows = state([{ id: 1 }]);

	<section>
		<button type="button" data-own onClick={() => (own.v = own.v === null ? 'primary' : null)}>Own</button>
		<div data-place="plain">
			<Chip name="plain/const/ternary" kind={fixed ? 'primary' : 'outline'} />
			<Chip name="plain/const/ternary-expr" kind={fixed ? name + '-' + fixed : name + '-outline'} />
			<Chip name="plain/const/nullish" kind={fixed ?? 'outline'} />
			<Chip name="plain/const/and" kind={fixed && 'primary'} />
			<Chip name="plain/const/template" kind={`btn-${fixed}`} />
			<Chip name="plain/state/ternary" kind={own.v ? 'primary' : 'outline'} />
			<Chip name="plain/state/nullish" kind={own.v ?? 'outline'} />
			<Chip name="plain/state/and" kind={own.v && 'primary'} />
			<Chip name="plain/state/template" kind={`btn-${own.v}`} />
			<Chip name="plain/computed/ternary" kind={inverse ? 'primary' : 'outline'} />
			<Chip name="plain/computed/nullish" kind={inverse ?? 'outline'} />
			<Chip name="plain/computed/and" kind={inverse && 'primary'} />
			<Chip name="plain/computed/template" kind={`btn-${inverse}`} />
			<Chip name="plain/prop/ternary" kind={v ? 'primary' : 'outline'} />
			<Chip name="plain/prop/nullish" kind={v ?? 'outline'} />
			<Chip name="plain/prop/and" kind={v && 'primary'} />
			<Chip name="plain/prop/template" kind={`btn-${v}`} />
			<Chip name="plain/field/ternary" kind={item.v ? 'primary' : 'outline'} />
			<Chip name="plain/field/nullish" kind={item.v ?? 'outline'} />
			<Chip name="plain/field/and" kind={item.v && 'primary'} />
			<Chip name="plain/field/template" kind={`btn-${item.v}`} />
		</div>
		@if (rows.length > 0) {
			<div data-place="if">
				<Chip name="if/const/ternary" kind={fixed ? 'primary' : 'outline'} />
				<Chip name="if/const/ternary-expr" kind={fixed ? name + '-' + fixed : name + '-outline'} />
				<Chip name="if/const/nullish" kind={fixed ?? 'outline'} />
				<Chip name="if/const/and" kind={fixed && 'primary'} />
				<Chip name="if/const/template" kind={`btn-${fixed}`} />
				<Chip name="if/state/ternary" kind={own.v ? 'primary' : 'outline'} />
				<Chip name="if/state/nullish" kind={own.v ?? 'outline'} />
				<Chip name="if/state/and" kind={own.v && 'primary'} />
				<Chip name="if/state/template" kind={`btn-${own.v}`} />
				<Chip name="if/computed/ternary" kind={inverse ? 'primary' : 'outline'} />
				<Chip name="if/computed/nullish" kind={inverse ?? 'outline'} />
				<Chip name="if/computed/and" kind={inverse && 'primary'} />
				<Chip name="if/computed/template" kind={`btn-${inverse}`} />
				<Chip name="if/prop/ternary" kind={v ? 'primary' : 'outline'} />
				<Chip name="if/prop/ternary-expr" kind={v ? name + '-' + v : name + '-outline'} />
				<Chip name="if/prop/nullish" kind={v ?? 'outline'} />
				<Chip name="if/prop/and" kind={v && 'primary'} />
				<Chip name="if/prop/template" kind={`btn-${v}`} />
				<Chip name="if/field/ternary" kind={item.v ? 'primary' : 'outline'} />
				<Chip name="if/field/ternary-expr" kind={item.v ? name + '-' + item.v : name + '-outline'} />
				<Chip name="if/field/nullish" kind={item.v ?? 'outline'} />
				<Chip name="if/field/and" kind={item.v && 'primary'} />
				<Chip name="if/field/template" kind={`btn-${item.v}`} />
			</div>
		}
		@for (const row of rows; key row.id) {
			<div data-place="for" data-row={row.id}>
				<Chip name="for/const/ternary" kind={fixed ? 'primary' : 'outline'} />
				<Chip name="for/const/ternary-expr" kind={fixed ? name + '-' + fixed : name + '-outline'} />
				<Chip name="for/const/nullish" kind={fixed ?? 'outline'} />
				<Chip name="for/const/and" kind={fixed && 'primary'} />
				<Chip name="for/const/template" kind={`btn-${fixed}`} />
				<Chip name="for/state/ternary" kind={own.v ? 'primary' : 'outline'} />
				<Chip name="for/state/nullish" kind={own.v ?? 'outline'} />
				<Chip name="for/state/and" kind={own.v && 'primary'} />
				<Chip name="for/state/template" kind={`btn-${own.v}`} />
				<Chip name="for/computed/ternary" kind={inverse ? 'primary' : 'outline'} />
				<Chip name="for/computed/nullish" kind={inverse ?? 'outline'} />
				<Chip name="for/computed/and" kind={inverse && 'primary'} />
				<Chip name="for/computed/template" kind={`btn-${inverse}`} />
				<Chip name="for/prop/ternary" kind={v ? 'primary' : 'outline'} />
				<Chip name="for/prop/nullish" kind={v ?? 'outline'} />
				<Chip name="for/prop/and" kind={v && 'primary'} />
				<Chip name="for/prop/template" kind={`btn-${v}`} />
				<Chip name="for/field/ternary" kind={item.v ? 'primary' : 'outline'} />
				<Chip name="for/field/nullish" kind={item.v ?? 'outline'} />
				<Chip name="for/field/and" kind={item.v && 'primary'} />
				<Chip name="for/field/template" kind={`btn-${item.v}`} />
			</div>
		}
	</section>
}
