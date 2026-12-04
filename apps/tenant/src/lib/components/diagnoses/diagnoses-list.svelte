<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { useDiagnoses } from '$lib/hooks/diagnoses/use-diagnoses';
	import {
		canAccessDiagnoses,
		canActOnDiagnosis,
		diagnosisLabel,
		diagnosisSession
	} from '$lib/utils/diagnoses';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	let { context, onCreate }: { context: DiagnosisContext; onCreate?: () => void } = $props();
	let offset = $state(0);
	const query = useDiagnoses(
		() => context,
		() => ({ limit: 10, offset })
	);
	const allowed = $derived(canAccessDiagnoses(stores, context));
	const total = $derived(query.data?.meta?.total ?? 0);
	$effect(() => {
		if (query.isSuccess && offset > 0 && offset >= total)
			offset = Math.max(0, Math.ceil(total / 10) - 1) * 10;
	});
	function open(diagnosis: DiagnosisItem, mode: 'update' | 'entered_in_error') {
		if (!canActOnDiagnosis(stores, context, diagnosis, mode)) return;
		const next = {
			...context,
			diagnosis: $state.snapshot(diagnosis),
			mode,
			session: diagnosisSession(stores)
		};
		stores.AppStore.toggleModals({ name: AppModals.ENCOUNTER_DETAILS_MODAL, open: false });
		stores.AppStore.toggleModals({
			name: AppModals.DIAGNOSIS_MODAL,
			open: true,
			context: next
		});
	}
</script>

{#if !allowed}<EmptyState
		compact
		title="Diagnosis access unavailable"
		description="Your permission or session changed."
	/>
{:else if query.isPending}
	<div class="space-y-3" aria-label="Loading diagnoses">
		{#each [0, 1, 2] as row (row)}<Card class="gap-3 p-4"
				><Skeleton class="h-5 w-48" /><Skeleton class="h-5 w-36" /><Skeleton
					class="h-4 w-full"
				/><Skeleton class="h-9 w-28" /></Card
			>{/each}
	</div>
{:else if query.isError}<EmptyState
		compact
		kind="error"
		title="Couldn’t load diagnoses"
		description={parseError(query.error)}
		onAction={() => {
			void query.refetch();
		}}
	/>
{:else if !query.data?.data.length}<EmptyState
		compact
		title="No diagnoses recorded"
		description="Diagnoses assessed during this visit will appear here. This is not the ongoing problem list."
		actionLabel={onCreate ? 'Add diagnosis' : undefined}
		onAction={onCreate}
	/>
{:else}
	<ol class="space-y-3" aria-label="Encounter diagnoses">
		{#each query.data.data as item (item.uid)}<li>
				<Card class="gap-3 p-4">
					<h3 class="text-sm font-semibold break-words">{item.display}</h3>
					<p class="text-xs text-muted-foreground">ICD-11 · {item.code} · {item.code_version}</p>
					<div class="flex flex-wrap gap-2">
						<Badge variant={item.priority === 'primary' ? 'default' : 'secondary'}
							>{diagnosisLabel(item.priority)}</Badge
						><Badge variant="secondary">{diagnosisLabel(item.verification_status)}</Badge
						>{#if item.verification_status !== 'entered-in-error'}<Badge variant="secondary"
								>{diagnosisLabel(item.clinical_status)}</Badge
							>{/if}
					</div>
					{#if item.supporting_notes}<p class="text-sm break-words whitespace-pre-wrap">
							{item.supporting_notes}
						</p>{/if}
					<p class="text-xs text-muted-foreground">
						Recorded {encounterDate(item.created_at, context.timezone)} · Updated {encounterDate(
							item.updated_at,
							context.timezone
						)}
					</p>
					{#if item.verification_status === 'entered-in-error'}<div
							class="rounded-lg border p-3 text-sm"
						>
							<p>Reason: {item.entered_in_error_reason ?? 'Unavailable'}</p>
							{#if item.entered_in_error_at}<p class="mt-1 text-xs text-muted-foreground">
									Corrected {encounterDate(item.entered_in_error_at, context.timezone)}
								</p>{/if}
						</div>{/if}
					<div class="flex flex-wrap gap-2">
						{#if canActOnDiagnosis(stores, context, item, 'update')}<Button
								variant="secondary"
								onclick={() => open(item, 'update')}>Edit diagnosis</Button
							>{/if}{#if canActOnDiagnosis(stores, context, item, 'entered_in_error')}<Button
								variant="destructive"
								onclick={() => open(item, 'entered_in_error')}>Mark entered in error</Button
							>{/if}
					</div>
				</Card>
			</li>{/each}
	</ol>
	{#if total > 10}<div class="flex items-center justify-between gap-2 pt-3">
			<Button
				variant="secondary"
				disabled={!offset || query.isFetching}
				onclick={() => (offset -= 10)}>Previous</Button
			><span class="text-xs text-muted-foreground"
				>{offset + 1}–{Math.min(offset + 10, total)} of {total}</span
			><Button
				variant="secondary"
				disabled={offset + 10 >= total || query.isFetching}
				onclick={() => (offset += 10)}>Next</Button
			>
		</div>{/if}
{/if}
