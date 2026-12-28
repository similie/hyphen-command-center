<script lang="ts">
  import { beforeNavigate } from "$app/navigation";
  import { page } from "$app/state";
  import { Toast, Toasts } from "$components";
  import { SessionEnded } from "$components/account";
  import { NotForThem } from "$components/shell";
  import { Primary } from "$layouts";
  import {
    adoptPreferences,
    outage,
    seenAs,
    siteUser,
    t,
    viewAs,
    watchConnection,
  } from "$lib";
  import { flowbite } from "$lib/flowbite";
  import { roleFor } from "$lib/navigation";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
  import { ThemeProvider } from "flowbite-svelte";
  import { onMount } from "svelte";
  let { children } = $props();
  const real = $derived(page.data?.session?.user);
  const seen = $derived(seenAs(real, $viewAs));
  /** The server goes by the real role, so it did send this page. */
  const hidden = $derived(
    !!seen && seen !== real && (roleFor(page.url.pathname) ?? 0) > seen.role,
  );
  $effect(() => siteUser.set(seen));
  $effect(() => {
    const data = page.data;
    if (data.profiles && data.profiles.length > 0) {
      DeviceProfileStore.set(data.profiles);
    }
  });

  // Once: from here on this page knows better than what it was opened with.
  onMount(() => adoptPreferences(page.data?.userConfig));
  onMount(watchConnection);
  // The browser would show its own page, and what is here would be gone.
  beforeNavigate(({ cancel, willUnload }) => {
    if (!$outage || willUnload) return;
    cancel();
    Toast.warning(
      t("That page needs a connection. Try again when it is back."),
      5000,
    );
  });
</script>

<Toasts />
<ThemeProvider theme={flowbite}>
  <Primary>
    {#if hidden}<NotForThem />{:else}{@render children()}{/if}
  </Primary>
  <SessionEnded />
</ThemeProvider>
