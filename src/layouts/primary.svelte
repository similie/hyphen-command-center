<script lang="ts">
  import { Notices, PageFooter, TopNav, ViewingAs } from "$components/shell";
  import { ScrollTopValue } from "$lib";
  import type { Snippet } from "svelte";
  let { children } = $props<{ children: Snippet }>();

  const scrolled = () =>
    ScrollTopValue.set({
      top: window.scrollY,
      height: document.documentElement.scrollHeight,
    });
</script>

<svelte:window onscroll={scrolled} />

<div class="flex min-h-dvh flex-col">
  <TopNav />
  <Notices />
  <ViewingAs />
  <main
    id="main-body-content"
    tabindex="-1"
    class="flex min-w-0 flex-1 flex-col outline-none!"
  >
    {@render children()}
  </main>
  <PageFooter />
</div>
