<script lang="ts">
  import { untrack } from 'svelte';
  import * as Form from '$lib/components/ui/form/index.js';
  import * as Popover from '$lib/components/ui/popover/index.js';
  import * as Command from '$lib/components/ui/command/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Skeleton } from '$lib/components/ui/skeleton/index.js';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import { cn } from '$lib/utils.js';
  import type { SearchableSelectFieldProps, SearchableSelectOption } from './types.js';

  let {
    label,
    placeholder = 'Select an option',
    options = [],
    value = $bindable(''),
    onValueChange,
    selectedOption,
    onSelectionChange,
    search = $bindable(''),
    onSearchChange,
    filterMode = 'local',
    open = $bindable(false),
    onOpenChange,
    disabled = false,
    required = false,
    name,
    floatingLabel = true,
    description,
    isLoading = false,
    isSearching = false,
    isLoadingMore = false,
    error = '',
    onRetry,
    hasMore = false,
    onLoadMore,
    labels: labelOverrides,
    class: className
  }: SearchableSelectFieldProps = $props();
  let trigger = $state<HTMLButtonElement | null>(null);
  let input = $state<HTMLInputElement | null>(null);
  let focused = $state(false);
  let cachedSelection = $state<SearchableSelectOption | null>(null);
  let themeStyle = $state('');
  let themeClass = $state('');
  const labels = $derived({
    search: `Search ${label.toLowerCase()}`,
    loading: 'Loading options…',
    searching: 'Searching…',
    empty: 'No options available.',
    noResults: 'No matching options.',
    retry: 'Try again',
    loadMore: 'Load more',
    loadingMore: 'Loading more…',
    ...labelOverrides
  });
  const selected = $derived(
    options.find((option) => option.value === value) ??
      (selectedOption?.value === value ? selectedOption : null) ??
      (cachedSelection?.value === value ? cachedSelection : null)
  );
  const floating = $derived(open || focused || !!value);
  const busy = $derived(isLoading || isSearching);
  const visibleOptions = $derived(
    filterMode === 'remote'
      ? options
      : options.filter((option) =>
          option.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
        )
  );
  $effect(() => {
    const next =
      options.find((option) => option.value === value) ??
      (selectedOption?.value === value ? selectedOption : null);
    if (next) cachedSelection = { ...next };
    else if (!value) cachedSelection = null;
  });
  $effect(() => {
    if (disabled && open) setOpen(false);
  });
  $effect(() => {
    if (open && trigger) untrack(captureTheme);
  });
  function captureTheme() {
    if (!trigger) return;
    const style = getComputedStyle(trigger);
    themeStyle =
      Array.from(style)
        .filter(
          (name) =>
            name.startsWith('--') && !name.startsWith('--tw-') && !name.startsWith('--bits-')
        )
        .map((name) => `${name}: ${style.getPropertyValue(name)};`)
        .join('') + `font-family: ${style.fontFamily}; color-scheme: ${style.colorScheme};`;
    const theme = trigger.closest('.dark, .light');
    themeClass = theme?.classList.contains('dark')
      ? 'dark'
      : theme?.classList.contains('light')
        ? 'light'
        : '';
  }
  function setOpen(next: boolean) {
    if (next && disabled) return;
    if (next) captureTheme();
    open = next;
    onOpenChange?.(next);
  }
  function select(option: SearchableSelectOption) {
    if (disabled || busy || option.disabled) return;
    cachedSelection = { ...option };
    value = option.value;
    onValueChange?.(value);
    onSelectionChange?.({ ...option });
    setOpen(false);
  }
</script>

<div class={cn('flex w-full flex-col gap-1', className)} data-slot="searchable-select-field">
  <Form.Control>
    {#snippet children({ props: controlProps })}
      <Popover.Root {open} onOpenChange={setOpen}>
        <div class="relative w-full">
          {#if !floatingLabel}<Form.Label>{label}</Form.Label>{/if}
          <Popover.Trigger
            {...controlProps}
            bind:ref={trigger}
            role="combobox"
            aria-label={label}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-required={required}
            {disabled}
            onfocus={() => (focused = true)}
            onblur={() => (focused = false)}
            onkeydown={(event) => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                setOpen(true);
              }
            }}
            class={cn(
              'border-border aria-invalid:border-destructive flex w-full items-center justify-between gap-1.5 rounded-xl border bg-white px-3 text-left text-sm transition-[color,box-shadow,background-color] outline-none focus-visible:border-neutral-950 disabled:cursor-not-allowed disabled:opacity-50',
              floatingLabel ? 'h-14 sm:h-16' : 'h-11'
            )}
          >
            <span
              class={cn(
                'min-w-0 flex-1 truncate',
                floatingLabel && floating && 'self-stretch pt-7 pb-2',
                !value && 'text-muted-foreground',
                floatingLabel && !floating && 'text-transparent'
              )}
            >
              {selected?.label ?? placeholder}
            </span>
            <span
              aria-hidden="true"
              class="bg-secondary text-secondary-foreground -mr-1 flex size-6 shrink-0 items-center justify-center rounded-xl"
            >
              {#if isLoading}<LoaderCircle class="size-3 animate-spin" />{:else}<ChevronDown
                  class="size-3"
                />{/if}
            </span>
          </Popover.Trigger>
          {#if floatingLabel}<Form.Label
              class={cn(
                'pointer-events-none absolute left-3 leading-none transition-all duration-150 ease-out select-none',
                floating
                  ? 'text-foreground top-2 text-xs'
                  : 'text-muted-foreground top-1/2 -translate-y-1/2 text-sm'
              )}>{label}</Form.Label
            >{/if}
          {#if name}<input type="hidden" {name} {value} {disabled} />{/if}
        </div>
        <Popover.Content
          align="start"
          sideOffset={6}
          role="dialog"
          aria-label={label}
          class={cn(
            'w-(--bits-popover-anchor-width) max-w-[calc(100vw-2rem)] min-w-60 gap-0 overflow-hidden rounded-xl p-1 shadow-lg',
            themeClass
          )}
          style={themeStyle}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            input?.focus();
          }}
        >
          <Command.Root shouldFilter={false} label={labels.search} class="p-0" loop>
            <Command.Input
              bind:ref={input}
              class="border-0 bg-transparent px-2 shadow-none focus:border-transparent focus:ring-0 focus:outline-none"
              value={search}
              aria-label={labels.search}
              placeholder={labels.search}
              oninput={(event) => {
                search = event.currentTarget.value;
                onSearchChange?.(search);
              }}
            />
            {#if busy}<div
                role="status"
                aria-live="polite"
                class="text-muted-foreground flex items-center gap-2 px-3 py-2 text-xs"
              >
                <LoaderCircle class="size-3 animate-spin" aria-hidden="true" />{isLoading
                  ? labels.loading
                  : labels.searching}
              </div>{/if}
            <Command.List
              aria-label={`${label} options`}
              aria-busy={busy || isLoadingMore}
              class="max-h-60 p-1"
            >
              {#if isLoading && !visibleOptions.length}<div
                  class="space-y-2 p-2"
                  aria-hidden="true"
                >
                  <Skeleton class="h-8 w-full" /><Skeleton class="h-8 w-full" /><Skeleton
                    class="h-8 w-2/3"
                  />
                </div>
              {:else if !visibleOptions.length && !busy && !error}<p
                  role="status"
                  class="text-muted-foreground px-2 py-5 text-center text-sm"
                >
                  {search.trim() ? labels.noResults : labels.empty}
                </p>
              {:else}{#each visibleOptions as option (option.value)}<Command.Item
                    value={option.value}
                    data-checked={value === option.value}
                    disabled={disabled || busy || option.disabled}
                    onSelect={() => select(option)}
                    class="min-h-9 [&_svg]:size-3"
                    ><span class="min-w-0 flex-1"
                      ><span class="block truncate">{option.label}</span
                      >{#if option.description}<span
                          class={cn('block text-xs', !option.disabled && 'text-muted-foreground')}
                          >{option.description}</span
                        >{/if}</span
                    ></Command.Item
                  >{/each}{/if}
            </Command.List>
          </Command.Root>
          {#if error}<div class="space-y-2 border-t p-3">
              <p role="alert" class="text-destructive text-sm">{error}</p>
              {#if onRetry}<Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={disabled || busy || isLoadingMore}
                  onclick={onRetry}>{labels.retry}</Button
                >{/if}
            </div>{/if}
          {#if hasMore && onLoadMore}<div class="border-t p-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                class="w-full"
                isLoading={isLoadingMore}
                disabled={disabled || busy || isLoadingMore || !!error}
                onclick={onLoadMore}>{isLoadingMore ? labels.loadingMore : labels.loadMore}</Button
              >
            </div>{/if}
        </Popover.Content>
      </Popover.Root>
    {/snippet}
  </Form.Control>
  {#if description}<Form.Description
      >{#if typeof description === 'string'}{description}{:else}{@render description()}{/if}</Form.Description
    >{/if}
  <Form.FieldErrors />
</div>
