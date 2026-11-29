<script lang="ts">
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
</script>

<div
	class="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)]"
	role="status"
	aria-label="Loading patient profile"
>
	<Card class="items-center p-6"
		><Skeleton class="size-24 rounded-full" /><Skeleton class="mt-3 h-6 w-3/4" /><Skeleton
			class="h-4 w-1/2"
		/>
		<div class="mt-5 grid w-full grid-cols-2 gap-5 border-y py-5">
			{#each Array.from({ length: 4 }, (_, i) => i) as i (i)}<div class="space-y-2">
					<Skeleton class="h-3 w-16" /><Skeleton class="h-4 w-20" />
				</div>{/each}
		</div>
		<div class="mt-4 w-full space-y-5">
			{#each Array.from({ length: 4 }, (_, i) => i) as i (i)}<div class="space-y-2">
					<Skeleton class="h-3 w-20" /><Skeleton class="h-4 w-3/4" />
				</div>{/each}
		</div></Card
	>
	<div class="space-y-5">
		<Card class="p-6"
			><div class="grid grid-cols-2 gap-6 xl:grid-cols-3">
				{#each Array.from({ length: 6 }, (_, i) => i) as i (i)}<div class="space-y-2">
						<Skeleton class="h-3 w-24" /><Skeleton class="h-5 w-28" />
					</div>{/each}
			</div></Card
		><Card class="p-6"
			><div class="flex gap-3 overflow-hidden border-b pb-4">
				{#each Array.from({ length: 4 }, (_, i) => i) as i (i)}<Skeleton class="h-9 w-24" />{/each}
			</div>
			<Skeleton class="mt-4 h-5 w-24" />
			<div class="mt-3 grid gap-5 sm:grid-cols-2">
				{#each Array.from({ length: 8 }, (_, i) => i) as i (i)}<div class="space-y-2">
						<Skeleton class="h-3 w-20" /><Skeleton class="h-4 w-3/4" />
					</div>{/each}
			</div></Card
		>
	</div>
</div>
