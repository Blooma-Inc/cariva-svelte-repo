<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import CarivaIcon from '$lib/assets/favicon.svg';

	import {
		SidebarHeader,
		Sidebar,
		SidebarContent,
		SidebarFooter,
		SidebarGroup,
		SidebarGroupLabel,
		SidebarMenu,
		SidebarMenuButton,
		SidebarMenuItem,
		SidebarMenuSub,
		SidebarMenuSubButton,
		SidebarMenuSubItem,
		SidebarRail,
		SidebarTrigger
	} from '@cariva/ui/components/ui/sidebar/index.js';
	import { menuCommon, getMenuForUser } from '$lib/configs/menu-items';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import {
		Collapsible,
		CollapsibleContent,
		CollapsibleTrigger
	} from '@cariva/ui/components/ui/collapsible/index.js';
	import NavUser from './nav-user.svelte';
	import { stores } from '$lib/store/index.svelte';
	import { useFetchTenant } from '$lib/hooks/tenant/use-fetch-Tenant';
	import { useFetchMyPermissions } from '$lib/hooks/permissions/use-fetch-my-permissions';
	import { Paragraph } from '@cariva/ui/components/ui/typography/index.js';
	import { useFetchCurrentUser } from '$lib/hooks/auth/use-fetch-current-user';

	const { AppStore, AuthStore } = stores;
	const isActive = (url: NonNullable<MenuItem['url']>) =>
		page.url.pathname === resolve(url) || page.url.pathname.startsWith(`${resolve(url)}/`);
	const permissionsQuery = useFetchMyPermissions();

	const isSubmenuActive = (submenu: { url: NonNullable<MenuItem['url']> }[]) =>
		submenu.some((item) => isActive(item.url));

	const isCurrentPath = (menuItem: MenuItem, currentPath: string): boolean => {
		if (!menuItem.url) return false;

		const url = resolve(menuItem.url);

		if (!menuItem.isNestable) return url === currentPath;

		return currentPath === url || currentPath.startsWith(url.endsWith('/') ? url : `${url}/`);
	};
	const tenantQuery = useFetchTenant();
	const currentUserQuery = useFetchCurrentUser();

	$effect(() => {
		if (tenantQuery.status === 'success' && tenantQuery.data) {
			AppStore.currentTenant = tenantQuery.data;
		}
	});

	$effect(() => {
		if (currentUserQuery.status === 'success' && currentUserQuery.data) {
			AuthStore.user = {
				...currentUserQuery.data
			};
		}
	});
</script>

<Sidebar collapsible="icon" variant="floating">
	<SidebarHeader
		class="flex h-16 shrink-0 flex-row items-center justify-between border-b border-sidebar-border md:h-14 md:py-1"
	>
		<SidebarMenu>
			<SidebarMenuItem>
				<SidebarMenuButton class="h-12 text-lg font-semibold group-data-[collapsible=icon]:p-0!">
					<span
						class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary"
					>
						<img src={CarivaIcon} alt="cariva logo" width={24} height={24} />
					</span>
					<span class="text-sidebar-foreground">Cariva</span>
				</SidebarMenuButton>
			</SidebarMenuItem>
		</SidebarMenu>
	</SidebarHeader>
	<SidebarContent>
		<SidebarGroup>
			<SidebarGroupLabel>Menu</SidebarGroupLabel>
			{#if permissionsQuery.status === 'pending'}
				loading
			{:else if permissionsQuery.status === 'error'}
				<div class="flex h-screen flex-col items-center justify-center">
					<Paragraph size="sm" class="text-sidebar-foreground/85"
						>Couldn't load your permissions. Try refreshing.</Paragraph
					>
				</div>
			{:else if permissionsQuery.status === 'success' && permissionsQuery.data}
				<SidebarMenu>
					{@const roleMenu = getMenuForUser([...permissionsQuery.data])}
					{#each roleMenu as roleItem (roleItem.title)}
						{#if !roleItem.submenu}
							<a href={resolve(roleItem.url)}>
								<SidebarMenuItem>
									<SidebarMenuButton
										isActive={isCurrentPath(roleItem, page.url.pathname)}
										tooltipContent={roleItem.title}
									>
										<roleItem.icon class="size-4 shrink-0" />
										<span>{roleItem.title}</span>
									</SidebarMenuButton>
								</SidebarMenuItem>
							</a>
						{:else}
							<Collapsible class="group/collapsible" open={isSubmenuActive(roleItem.submenu)}>
								<SidebarMenuItem>
									<CollapsibleTrigger>
										{#snippet child({ props })}
											<SidebarMenuButton
												{...props}
												tooltipContent={roleItem.title}
												isActive={isSubmenuActive(roleItem.submenu ?? [])}
											>
												<roleItem.icon class="size-4 shrink-0" />
												<span>{roleItem.title}</span>
												<ChevronRightIcon
													class="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90"
												/>
											</SidebarMenuButton>
										{/snippet}
									</CollapsibleTrigger>
									<CollapsibleContent>
										<SidebarMenuSub>
											{#each roleItem.submenu as subItem (subItem.title)}
												<SidebarMenuSubItem>
													<SidebarMenuSubButton
														href={resolve(subItem.url)}
														isActive={isCurrentPath(subItem as MenuItem, page.url.pathname)}
													>
														{subItem.title}
													</SidebarMenuSubButton>
												</SidebarMenuSubItem>
											{/each}
										</SidebarMenuSub>
									</CollapsibleContent>
								</SidebarMenuItem>
							</Collapsible>
						{/if}
					{/each}
				</SidebarMenu>
			{/if}
		</SidebarGroup>

		<SidebarGroup>
			<SidebarGroupLabel>Others</SidebarGroupLabel>
			<SidebarMenu>
				{#each menuCommon as item (item.title)}
					<a href={resolve(item.url)}>
						<SidebarMenuItem>
							<SidebarMenuButton
								tooltipContent={item.title}
								isActive={isCurrentPath(item, page.url.pathname)}
							>
								<item.icon class="size-4 shrink-0" />
								<span>{item.title}</span>
							</SidebarMenuButton>
						</SidebarMenuItem>
					</a>
				{/each}
			</SidebarMenu>
		</SidebarGroup>
	</SidebarContent>
	<div class="hidden shrink-0 justify-end p-2 group-data-[collapsible=icon]:justify-center md:flex">
		<SidebarTrigger
			class="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
		/>
	</div>
	<SidebarFooter class="border-t border-sidebar-border">
		<NavUser />
	</SidebarFooter>
	<SidebarRail />
</Sidebar>
