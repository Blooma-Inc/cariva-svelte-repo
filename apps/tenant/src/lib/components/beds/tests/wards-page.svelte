<script lang="ts">
	import WardsAndBeds from '$lib/components/facility/wards-and-beds.svelte';
	import { ids } from '$lib/components/admissions/tests/fixtures';
</script>

<WardsAndBeds branchUid={ids.branch} branchName="Surulere branch" timezone="Africa/Lagos" />
