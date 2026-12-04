<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { SidebarTrigger } from '@cariva/ui/components/ui/sidebar/index.js';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { stores } from '$lib/store/index.svelte';
	import { snakeCaseToSentenceCase } from '$lib/utils/strings';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';

	let { AuthStore } = stores;
	const role = $derived(AuthStore.user.role?.name ?? 'No role assigned');
</script>

<header class="sticky top-0 z-40 flex h-16 shrink-0 items-center gap-2 border-b bg-background px-4">
	<SidebarTrigger class="-ms-1 md:hidden" />

	<div class="flex w-full items-center justify-end">
		<div class="h-fit">
			<Button variant="ghost"
				><Badge class="text-[10px]">{snakeCaseToSentenceCase(role)}</Badge>
				<ChevronRightIcon class="size-3" /></Button
			>
		</div>
	</div>
</header>
