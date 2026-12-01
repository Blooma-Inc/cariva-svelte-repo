<script lang="ts" module>
  import type { FieldInputs } from '$lib/types';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { cn, type WithElementRef } from '$lib/utils.js';
  import type { CountryCode, Country } from 'svelte-tel-input/types';

  export type TelFieldProps = FieldInputs<
    WithElementRef<HTMLInputAttributes> & {
      country?: CountryCode | null;
      defaultCountry?: CountryCode | null;
      el?: HTMLInputElement;
      name?: string;
      placeholder?: string;
      disabled?: boolean;
      readonly?: boolean;
      class?: string;
      value: string;
      valid?: boolean;
      initialFormat?: 'international' | 'national';
      required?: boolean;
      floatingLabel?: boolean;
      countryLabel?: string;
      order?: ((a: Country, b: Country) => number) | undefined;
    }
  >;
</script>

<script lang="ts">
  import CountrySelector from './country-selector.svelte';
  import { InputGroup, InputGroupInput } from '$lib/components/ui/input-group';
  import * as Form from '$lib/components/ui/form';
  import { countries } from 'svelte-tel-input/assets';
  import { receivePhone, editPhone, changePhoneCountry } from './phone-value.js';

  let {
    ref = $bindable(null),
    class: className = undefined,
    defaultCountry = null,
    country = $bindable(defaultCountry),
    placeholder = $bindable(undefined),
    readonly = $bindable(false),
    disabled = $bindable(false),
    value = $bindable(''),
    valid = $bindable(false),
    floatingLabel = true,
    countryLabel = 'Country',
    order = undefined,
    initialFormat = 'international',
    name = undefined,
    label,
    description,
    ...rest
  }: TelFieldProps = $props();

  let rawInput = $state('');
  let focused = $state(false);
  let countryOpen = $state(false);

  let isFloating = $derived(
    focused || countryOpen || !!country || (value !== undefined && value !== null && value !== '')
  );

  let lastValue: string | undefined;
  let lastCountry: CountryCode | null | undefined;
  let lastFormat: typeof initialFormat | undefined;

  function remember() {
    lastValue = value;
    lastCountry = country;
    lastFormat = initialFormat;
  }

  function apply(next: ReturnType<typeof receivePhone>) {
    rawInput = next.display;
    valid = next.valid;
    country = next.country;
    value = next.value;
    remember();
  }

  $effect(() => {
    const incoming = value ?? '';
    if (incoming === lastValue && country === lastCountry && initialFormat === lastFormat) return;
    apply(receivePhone(incoming, country, initialFormat));
  });

  function handleInput(e: Event) {
    apply(editPhone((e.currentTarget as HTMLInputElement).value, country));
  }

  function handleCountryChange() {
    apply(changePhoneCountry(value, lastCountry ?? null, country, initialFormat));
  }
</script>

<div class="relative flex w-full min-w-0 flex-col gap-1">
  <Form.Control>
    {#snippet children({ props: controlProps })}
      {#if label && !floatingLabel}
        <Form.Label>
          {label}
        </Form.Label>
      {/if}

      <div
        class="flex w-full min-w-0 items-start gap-2"
        onfocusin={() => (focused = true)}
        onfocusout={() => (focused = false)}
      >
        <CountrySelector
          {order}
          {countries}
          disabled={disabled || readonly}
          bind:selected={country}
          bind:open={countryOpen}
          on:select={handleCountryChange}
          {floatingLabel}
          {isFloating}
          label={countryLabel}
          class="w-32 shrink-0 sm:w-36"
        />

        <div class="relative min-w-0 flex-1">
          <InputGroup
            class={cn(
              floatingLabel &&
                label &&
                'h-[var(--field-height,3.5rem)] sm:h-[var(--field-height,4rem)]'
            )}
          >
            <InputGroupInput
              {...controlProps}
              {...rest}
              bind:ref
              bind:value={rawInput}
              oninput={handleInput}
              {readonly}
              {disabled}
              {name}
              type="tel"
              aria-invalid={rawInput.length > 0 && !valid}
              required={rest.required}
              placeholder={floatingLabel && label && !isFloating ? '' : placeholder}
              class={cn(
                floatingLabel && label && 'h-full',
                floatingLabel && label && isFloating && 'pt-7 pb-2',
                className
              )}
            />
          </InputGroup>

          {#if floatingLabel && label}
            <Form.Label
              class={cn(
                'text-muted-foreground pointer-events-none absolute left-3 transition-all duration-150 ease-out select-none',
                isFloating
                  ? 'text-foreground top-2 text-xs leading-none'
                  : 'top-1/2 -translate-y-1/2 text-sm'
              )}
            >
              {label}
            </Form.Label>
          {/if}
        </div>
      </div>
    {/snippet}
  </Form.Control>

  {#if description}
    <Form.Description>
      {#if typeof description === 'string'}
        {description}
      {:else}
        {@render description()}
      {/if}
    </Form.Description>
  {/if}

  <Form.FieldErrors />
</div>
