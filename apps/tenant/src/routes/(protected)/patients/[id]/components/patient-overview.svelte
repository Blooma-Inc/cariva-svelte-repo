<script lang="ts">
	import { getLocalTimeZone } from '@internationalized/date';
	import { stores } from '$lib/store/index.svelte';
	import { encounterBranch, encounterDate } from '$lib/utils/encounter-workspace';
	import {
		usePatientOverview,
		canReadPatientOverview
	} from '$lib/hooks/patients/use-patient-overview';
	import { patientDate, primaryInsurance } from '$lib/utils/patient-profile';
	import { isTimezone } from '$lib/validators/branch-hours';
	import OverviewCard, { type PatientMetric } from './patient-overview-card.svelte';
	let {
		data,
		onEncounters,
		onAppointments
	}: { data: LinkedTenantPatientDetails; onEncounters?: () => void; onAppointments?: () => void } =
		$props();
	const branch = $derived(encounterBranch(stores));
	const uid = () => branch?.branch_uid ?? '';
	const timezone = $derived(
		branch && isTimezone(branch.timezone) ? branch.timezone : getLocalTimeZone()
	);
	const latest = usePatientOverview(() => data.patient_uid, uid, 'encounters');
	const next = usePatientOverview(() => data.patient_uid, uid, 'appointments');
	const admission = usePatientOverview(() => data.patient_uid, uid, 'admissions');
	const insurance = $derived(primaryInsurance(data.patient));
	function state(
		kind: 'encounters' | 'appointments' | 'admissions',
		query: { isPending: boolean; isError: boolean },
		value: string
	): Pick<PatientMetric, 'value' | 'state'> {
		if (!branch) return { value: 'No active branch context' };
		if (!canReadPatientOverview(uid(), kind)) return { value: 'Access restricted' };
		if (query.isPending) return { state: 'pending' };
		if (query.isError) return { state: 'error' };
		return { value };
	}
	const metrics = $derived<PatientMetric[]>([
		{ label: 'Registered', value: patientDate(data.created_at) },
		{
			label: 'Latest encounter',
			...state(
				'encounters',
				latest,
				latest.data ? encounterDate(latest.data.started_at, timezone) : 'No encounters recorded'
			),
			onRetry: () => {
				void latest.refetch();
			}
		},
		{
			label: 'Next booked appointment',
			onOpen:
				next.data && canReadPatientOverview(uid(), 'appointments') ? onAppointments : undefined,
			...state(
				'appointments',
				next,
				next.data ? encounterDate(next.data.starts_at, timezone) : 'No upcoming appointments'
			),
			onRetry: () => {
				void next.refetch();
			}
		},
		{
			label: 'Admission',
			...state(
				'admissions',
				admission,
				admission.data ? `Admitted · ${admission.data.admission_no}` : 'Not currently admitted'
			),
			onRetry: () => {
				void admission.refetch();
			}
		},
		{
			label: 'Insurance on file',
			value:
				insurance?.provider_name ||
				(data.patient.insurances.length ? 'Details recorded' : 'Not recorded')
		},
		{ label: 'Branch context', value: branch?.branch_name ?? 'Not selected' }
	]);
</script>

<OverviewCard
	{metrics}
	{onEncounters}
	scope={branch
		? `Visit and admission information is for ${branch.branch_name}. Times use ${timezone}.`
		: 'Visit and admission information requires an active branch context.'}
/>
