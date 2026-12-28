<script lang="ts">
  import { beforeNavigate } from "$app/navigation";
  import { page } from "$app/state";
  import { Toast, Toasts } from "$components";
  import { SessionEnded } from "$components/account";
  import { Primary } from "$layouts";
  import { outage, siteUser, t, userConfig, watchConnection } from "$lib";
  import { flowbite } from "$lib/flowbite";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
  import { ThemeProvider } from "flowbite-svelte";
  import { onMount } from "svelte";
  let { children } = $props();
  $effect(() => {
    const data = page.data;
    siteUser.set(data?.session?.user);
    if (data?.userConfig && !$userConfig) {
      userConfig.set(data.userConfig);
    }
    if (data.profiles && data.profiles.length > 0) {
      DeviceProfileStore.set(data.profiles);
    }
  });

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
    {@render children()}
  </Primary>
  <SessionEnded />
</ThemeProvider>
