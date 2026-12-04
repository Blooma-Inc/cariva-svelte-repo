<script lang="ts">
  import horizontal from './assets/horizontal-color.svg';
  import horizontalReverse from './assets/horizontal-reverse.svg';
  import tagline from './assets/horizontal-tagline-color.svg';
  import symbol from './assets/symbol-color.svg';
  import symbolReverse from './assets/symbol-reverse.svg';
  import { cn } from '$lib/utils.js';

  const logos = {
    horizontal: { src: horizontal, width: 512, height: 72 },
    'horizontal-reverse': { src: horizontalReverse, width: 512, height: 72 },
    tagline: { src: tagline, width: 512, height: 104 },
    symbol: { src: symbol, width: 79, height: 72 },
    'symbol-reverse': { src: symbolReverse, width: 79, height: 72 }
  };

  let {
    variant = 'horizontal',
    class: className
  }: {
    variant?: keyof typeof logos;
    class?: string;
  } = $props();

  const logo = $derived(logos[variant]);
</script>

<img
  src={logo.src}
  width={logo.width}
  height={logo.height}
  alt="Carivahealth"
  class={cn('block h-auto w-44 max-w-full shrink-0 object-contain', className)}
/>
