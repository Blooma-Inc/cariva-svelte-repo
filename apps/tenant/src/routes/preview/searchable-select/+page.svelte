<script lang="ts">
	import { superForm } from 'sveltekit-superforms';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { SearchableSelectField } from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import {
		Card,
		CardHeader,
		CardTitle,
		CardDescription,
		CardContent
	} from '@cariva/ui/components/ui/card/index.js';
	import {
		Sheet,
		SheetContent,
		SheetHeader,
		SheetTitle,
		SheetDescription,
		SheetTrigger
	} from '@cariva/ui/components/ui/sheet/index.js';
	const form = superForm({ local: '', remote: '', sheet: '' }, { SPA: true, validators: false });
	const { form: data } = form;
	const names = [
		'Ada Okoro',
		'Bola Adeyemi',
		'Chidi Nwosu',
		'Dami Bello',
		'Efe Okafor',
		'Femi Ojo',
		'Grace Musa',
		'Hauwa Ali',
		'Ife George',
		'Jane Peter',
		'Kunle James',
		'Lola Akin'
	];
	const all = names.map((label, i) => ({ value: String(i), label, disabled: i === 3 }));
	let search = $state('');
	let limit = $state(5);
	let loadingMore = $state(false);
	let loading = $state(false);
	let error = $state(false);
	const matches = $derived(
		all.filter((o) => o.label.toLowerCase().includes(search.trim().toLowerCase()))
	);
	async function more() {
		loadingMore = true;
		await new Promise((resolve) => setTimeout(resolve, 600));
		limit += 5;
		loadingMore = false;
	}
</script>

<svelte:head><title>Searchable select · Cariva</title></svelte:head>
<main class="min-h-screen bg-background px-5 py-10 text-foreground sm:px-10">
	<div class="mx-auto flex max-w-3xl flex-col gap-6">
		<header class="space-y-2">
			<h1 class="text-3xl font-semibold">Searchable select fields</h1>
			<p class="text-muted-foreground">
				Demo options only. Search, request states and pagination stay inside the field’s dropdown.
			</p>
		</header>
		<Card
			><CardHeader
				><CardTitle>Local options</CardTitle><CardDescription
					>Keyboard navigation and case-insensitive label search.</CardDescription
				></CardHeader
			><CardContent
				><FormField {form} name="local"
					><SearchableSelectField
						label="Practitioner"
						options={all}
						bind:value={$data.local}
					/></FormField
				></CardContent
			></Card
		>
		<Card
			><CardHeader
				><CardTitle>Paginated options</CardTitle><CardDescription
					>Simulated remote results. The selected label stays visible when results change.</CardDescription
				></CardHeader
			><CardContent class="space-y-4">
				<FormField {form} name="remote"
					><SearchableSelectField
						label="Remote practitioner"
						filterMode="remote"
						bind:value={$data.remote}
						{search}
						onSearchChange={(next) => {
							search = next;
							limit = 5;
						}}
						options={loading || error ? [] : matches.slice(0, limit)}
						isLoading={loading}
						error={error ? 'Couldn’t load practitioners. Please try again.' : ''}
						onRetry={() => (error = false)}
						hasMore={limit < matches.length}
						isLoadingMore={loadingMore}
						onLoadMore={() => {
							void more();
						}}
					/></FormField
				>
				<div class="flex flex-wrap gap-2">
					<Button
						variant="secondary"
						onclick={() => {
							loading = !loading;
						}}>Simulate loading</Button
					><Button variant="secondary" onclick={() => (error = !error)}>Toggle request error</Button
					>
				</div>
			</CardContent></Card
		>
		<Card
			><CardHeader
				><CardTitle>Inside a sheet</CardTitle><CardDescription
					>Check nested popover focus, Escape and selection.</CardDescription
				></CardHeader
			><CardContent
				><Sheet
					><SheetTrigger class="rounded-xl border px-4 py-2 text-sm"
						>Open sheet example</SheetTrigger
					><SheetContent
						><SheetHeader
							><SheetTitle>Assign practitioner</SheetTitle><SheetDescription
								>Search and select an option without leaving the sheet.</SheetDescription
							></SheetHeader
						>
						<div class="px-4">
							<FormField {form} name="sheet"
								><SearchableSelectField
									label="Sheet practitioner"
									options={all}
									bind:value={$data.sheet}
								/></FormField
							>
						</div></SheetContent
					></Sheet
				></CardContent
			></Card
		>
	</div>
</main>
