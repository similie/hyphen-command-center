<script lang="ts">
  import { page } from "$app/state";
  import { Toasts } from "$components";
  import { Earth } from "$components/account";
  import { SiteName } from "$components/shell";
  import Start from "$components/shell/Start.svelte";
  import { _t, clock, siteUser } from "$lib";
  let { children } = $props();
  $effect(() => siteUser.set(page.data.session?.user));
  const utc = $derived(new Date($clock).toISOString().slice(11, 16));
</script>

<Start>
  <Toasts />
  <div
    class="relative flex min-h-dvh items-center overflow-hidden px-[clamp(16px,6vw,110px)] py-8"
  >
    <Earth />
    <div class="relative grid w-full max-w-[420px] gap-3.5">
      <header><SiteName /></header>
      <main
        class="grid gap-[18px] rounded-xl border border-hairline bg-raised p-7 max-[420px]:p-5"
      >
        {@render children()}
      </main>
      <footer class="text-[13px]/5 text-muted">
        {$_t("Day and night on Earth, {time} UTC", { values: { time: utc } })}
      </footer>
    </div>
  </div>
</Start>
