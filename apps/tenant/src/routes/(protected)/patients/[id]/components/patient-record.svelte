<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getLocalTimeZone, today } from '@internationalized/date';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Tabs, TabsList, TabsTrigger, TabsContent } from '@cariva/ui/components/ui/tabs/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import * as Avatar from '@cariva/ui/components/ui/avatar/index.js';
	import IdCard from '@lucide/svelte/icons/id-card';
	import CalendarClock from '@lucide/svelte/icons/calendar-clock';
	import ClipboardList from '@lucide/svelte/icons/clipboard-list';
	import FileCheck from '@lucide/svelte/icons/file-check';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import History from '@lucide/svelte/icons/history';
	import Info from '@lucide/svelte/icons/info';
	import ProfileSection from '../../components/profile-section.svelte';
	import {
		patientName,
		patientDate,
		patientAge,
		primaryInsurance,
		type PatientTab
	} from '$lib/utils/patient-profile';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { getInitials, snakeCaseToSentenceCase } from '$lib/utils/strings';
	let {
		data,
		tab,
		onTabChange,
		overview,
		encounters,
		appointments,
		corrections,
		vitals,
		allergies,
		investigations,
		readOnly = false,
		timezone = getLocalTimeZone()
	}: {
		data: LinkedTenantPatientDetails;
		tab: PatientTab;
		onTabChange: (tab: PatientTab) => void;
		overview: Snippet;
		encounters?: Snippet;
		appointments?: Snippet;
		corrections?: Snippet;
		vitals?: Snippet;
		allergies?: Snippet;
		investigations?: Snippet;
		readOnly?: boolean;
		timezone?: string;
	} = $props();
	const patient = $derived(data.patient);
	const name = $derived(patientName(patient));
	const details = $derived(patient.personal_detail);
	const insurance = $derived(primaryInsurance(patient));
	const contact = $derived(patient.contacts.find((item) => item.is_primary) ?? patient.contacts[0]);
	const address = $derived(
		patient.addresses.find((item) => item.is_current) ?? patient.addresses[0]
	);
	const contactGroups = $derived([
		{
			label: 'Emergency contacts',
			people: patient.contact_persons
				.filter((p) => p.role !== 'next_of_kin')
				.toSorted((a, b) => a.priority - b.priority)
		},
		{
			label: 'Next of kin',
			people: patient.contact_persons
				.filter((p) => p.role === 'next_of_kin')
				.toSorted((a, b) => a.priority - b.priority)
		}
	]);
	const events = $derived(
		[
			{
				label: 'Patient record added to this tenant',
				at: data.created_at,
				detail: `Registration source: ${snakeCaseToSentenceCase(data.source)}`
			},
			...(patient.updated_at !== patient.created_at
				? [
						{
							label: 'Patient record last updated',
							at: patient.updated_at,
							detail: 'Latest update timestamp supplied by the patient record.'
						}
					]
				: [])
		].toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at))
	);
</script>

<div class="space-y-4">
	{#if readOnly}<p
			class="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-xs text-muted-foreground"
		>
			<Info class="size-3 shrink-0" />You have read-only access to this patient view.
		</p>{/if}
	<div
		class="grid min-w-0 items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)]"
	>
		<aside
			class="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto"
			aria-label="Patient summary"
		>
			<Card class="gap-0 p-5 sm:p-6">
				<div class="flex flex-col items-center gap-3 border-b pb-5 text-center">
					<Avatar.Root class="size-24"
						><Avatar.Fallback class="bg-primary/10 text-2xl text-primary"
							>{getInitials(name)}</Avatar.Fallback
						></Avatar.Root
					>
					<div class="min-w-0 space-y-1">
						<h1 class="text-xl leading-snug font-semibold break-words">{name}</h1>
						<p class="text-sm text-muted-foreground">{data.patient_no}</p>
					</div>
					{#if insurance?.provider_name}<p class="text-xs">
							<ShieldCheck class="mr-1 inline size-3 text-primary" />Insurance on file:
							<span class="font-medium text-primary">{insurance.provider_name}</span>
						</p>{/if}
				</div>
				<section class="space-y-4 border-b py-5">
					<h2 class="text-sm font-medium">Personal information</h2>
					<dl class="grid grid-cols-2 gap-4 text-sm">
						{#each [{ label: 'Gender', value: snakeCaseToSentenceCase(patient.gender) }, { label: 'Age', value: patientAge(patient.date_of_birth, today(timezone).toString()) }, { label: 'Date of birth', value: patientDate(patient.date_of_birth) }] as item (item.label)}<div
							>
								<dt class="text-muted-foreground">{item.label}</dt>
								<dd class="mt-1 font-medium">{item.value}</dd>
							</div>{/each}
					</dl>
				</section>
				<section class="space-y-4 pt-5">
					<h2 class="text-sm font-medium">Contact information</h2>
					<dl class="space-y-4 text-sm">
						{#each [{ label: 'Primary phone', value: contact?.primary_phone }, { label: 'Secondary phone', value: contact?.secondary_phone }, { label: 'Email', value: contact?.email }, { label: 'Home address', value: address ? [address.address, address.lga, address.state, address.country, address.zip_code]
												.filter(Boolean)
												.join(', ') : null }] as item (item.label)}<div>
								<dt class="text-muted-foreground">{item.label}</dt>
								<dd class="mt-1 font-medium break-words">{item.value || '-'}</dd>
							</div>{/each}
					</dl>
				</section>
			</Card>
		</aside>
		<div class="flex min-w-0 flex-col gap-5">
			{@render overview()}
			<Card class="min-w-0 gap-0 py-0">
				<Tabs
					value={tab}
					onValueChange={(value) => onTabChange(value as PatientTab)}
					class="min-w-0 gap-0"
				>
					<div class="min-w-0 overflow-x-auto border-b p-3 sm:px-5">
						<TabsList
							class="h-auto min-w-max justify-start gap-1 rounded-xl"
							aria-label="Patient sections"
						>
							<TabsTrigger value="demographics"><IdCard class="size-3" />Demographics</TabsTrigger>
							{#if appointments}<TabsTrigger value="appointments"
									><CalendarClock class="size-3" />Appointments</TabsTrigger
								>{/if}
							{#if encounters}<TabsTrigger value="encounters"
									><ClipboardList class="size-3" />Encounters</TabsTrigger
								>{/if}
							{#if corrections}<TabsTrigger value="corrections"
									><IdCard class="size-3" />Requests</TabsTrigger
								>{/if}
							{#if vitals}<TabsTrigger value="vitals"><History class="size-3" />Vitals</TabsTrigger
								>{/if}
							{#if investigations}<TabsTrigger value="investigations">Investigations</TabsTrigger
								>{/if}
							{#if allergies}<TabsTrigger value="allergies">Allergies</TabsTrigger>{/if}
							<TabsTrigger value="consents"><FileCheck class="size-3" />Consents</TabsTrigger>
							<TabsTrigger value="insurance"><ShieldCheck class="size-3" />Insurance</TabsTrigger>
							<TabsTrigger value="timeline"><History class="size-3" />Timeline</TabsTrigger>
						</TabsList>
					</div>
					<div class="min-w-0 p-4 sm:p-6">
						<TabsContent value="demographics" class="space-y-7">
							<ProfileSection
								plain
								title="Details"
								items={[
									{ label: 'Full name', value: name },
									{ label: 'Date of birth', value: patientDate(patient.date_of_birth) },
									{ label: 'Nationality', value: details?.nationality },
									{ label: 'State of origin', value: details?.state_of_origin },
									{ label: 'LGA of origin', value: details?.lga_of_origin },
									{ label: 'Religion', value: details?.religion },
									{ label: 'Occupation', value: details?.occupation },
									{ label: 'Education', value: details?.education_level }
								]}
							/>
							{#each contactGroups as group (group.label)}<section class="space-y-4">
									<h2 class="border-b pb-3 text-base font-semibold">{group.label}</h2>
									{#each group.people as person, index (index)}<ProfileSection
											plain
											title={`Priority ${person.priority ?? index + 1}`}
											items={[
												{ label: 'Name', value: person.full_name },
												{ label: 'Relationship', value: person.relationship_to_patient },
												{ label: 'Primary phone', value: person.primary_phone },
												{ label: 'Secondary phone', value: person.secondary_phone },
												{ label: 'Email', value: person.email },
												{ label: 'Address', value: person.street_address }
											]}
										/>{:else}<EmptyState
											compact
											title={`No ${group.label.toLowerCase()} recorded`}
											description="These details have not been added to the patient record."
										/>{/each}
								</section>{/each}
							{#each patient.contacts as item, index (index)}<ProfileSection
									plain
									title={item.is_primary ? 'Primary contact' : `Contact ${index + 1}`}
									items={[
										{ label: 'Primary phone', value: item.primary_phone },
										{ label: 'Secondary phone', value: item.secondary_phone },
										{ label: 'Email', value: item.email }
									]}
								/>{/each}
							{#each patient.addresses as item, index (index)}<ProfileSection
									plain
									title={item.is_current ? 'Current address' : `Address ${index + 1}`}
									items={[
										{ label: 'Address', value: item.address },
										{ label: 'LGA', value: item.lga },
										{ label: 'State', value: item.state },
										{ label: 'Country', value: item.country },
										{ label: 'Postal code', value: item.zip_code }
									]}
								/>{/each}
							<ProfileSection
								plain
								title="Registration"
								items={[
									{ label: 'Patient number', value: data.patient_no },
									{ label: 'Registered', value: encounterDate(data.created_at, timezone) },
									{ label: 'Source', value: snakeCaseToSentenceCase(data.source) },
									{ label: 'Imported patient number', value: data.imported_patient_no }
								]}
							/>
						</TabsContent>
						<TabsContent value="appointments"
							>{#if tab === 'appointments' && appointments}{@render appointments()}{/if}</TabsContent
						>
						<TabsContent value="encounters"
							>{#if tab === 'encounters' && encounters}{@render encounters()}{/if}</TabsContent
						>
						<TabsContent value="corrections"
							>{#if tab === 'corrections' && corrections}{@render corrections()}{/if}</TabsContent
						>
						<TabsContent value="vitals"
							>{#if tab === 'vitals' && vitals}{@render vitals()}{/if}</TabsContent
						>
						<TabsContent value="investigations"
							>{#if tab === 'investigations' && investigations}{@render investigations()}{/if}</TabsContent
						>
						<TabsContent value="allergies"
							>{#if tab === 'allergies' && allergies}{@render allergies()}{/if}</TabsContent
						>
						<TabsContent value="consents"
							><EmptyState
								compact
								title="Consent records are not available yet"
								description="This view cannot confirm whether consent has been given, refused, or withdrawn."
							/></TabsContent
						>
						<TabsContent value="insurance" class="space-y-6"
							>{#each patient.insurances as item, index (index)}<section class="space-y-4">
									<div class="flex items-center gap-2">
										<h2 class="text-base font-semibold">
											{item.provider_name || 'Insurance record'}
										</h2>
										{#if item.is_primary}<Badge variant="secondary">Primary</Badge>{/if}
									</div>
									<ProfileSection
										plain
										title={`Insurance details${patient.insurances.length > 1 ? ` ${index + 1}` : ''}`}
										items={[
											{ label: 'Provider', value: item.provider_name },
											{
												label: 'Insurance type',
												value: snakeCaseToSentenceCase(item.insurance_type)
											},
											{ label: 'Enrollee ID', value: item.enrollee_id },
											{ label: 'Plan', value: item.plan_name }
										]}
									/>
								</section>{:else}<EmptyState
									compact
									title="No insurance recorded"
									description="Insurance details have not been added to this patient’s record."
								/>{/each}</TabsContent
						>
						<TabsContent value="timeline" class="space-y-5"
							><div>
								<h2 class="text-base font-semibold">Record timeline</h2>
								<p class="mt-1 text-sm text-muted-foreground">
									Registration and last-updated timestamps only. Detailed activity history is not
									available yet.
								</p>
								<p class="mt-1 text-xs text-muted-foreground">Times use {timezone}.</p>
							</div>
							<ol class="space-y-5">
								{#each events as event (event.label)}<li class="border-l-2 border-primary pl-4">
										<div class="flex flex-wrap justify-between gap-2">
											<h3 class="text-sm font-medium">{event.label}</h3>
											<time class="text-xs text-muted-foreground" datetime={event.at}
												>{encounterDate(event.at, timezone)}</time
											>
										</div>
										<p class="mt-1 text-sm text-muted-foreground">{event.detail}</p>
									</li>{/each}
							</ol></TabsContent
						>
					</div></Tabs
				></Card
			>
		</div>
	</div>
</div>
