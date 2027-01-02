<script lang="ts">
  import { page } from "$app/state";
  import Flash from "$components/flash/Flash.svelte";
  import UpdateNews from "$components/flash/UpdateNews.svelte";
  import Loaded from "$components/fleet/Loaded.svelte";
  import DeviceStatus from "$components/models/current/devices/DeviceStatus.svelte";
  import DeviceProblems from "$components/problems/DeviceProblems.svelte";
  import { Button } from "$components/ui";
  import { Page } from "$layouts";
  import { _t, clock, siteUser, UserRoles, type IDevice } from "$lib";
  import { forDevice } from "$lib/forwarders";
  import { DEVICE_TABS } from "$lib/navigation";
  import { OpenDevice, shareDevice } from "$lib/open-device.svelte";
  import { Problems } from "$lib/open-problems.svelte";
  import { isPlaced } from "$lib/places";
  import { timeIn } from "$lib/time-zones";
  import { onMount, type Snippet } from "svelte";
  import { locale } from "svelte-i18n";
  /** What the tabs of one device have in common: its name, its state and its data. */
  let {
    device,
    manages,
    children,
  }: { device: IDevice; manages: boolean; children: Snippet } = $props();

  const open = new OpenDevice(device, manages);
  shareDevice(open);
  onMount(() => open.follow());
  const problems = new Problems(String(device.id));
  onMount(problems.follow);
  const load = async () => {
    const loaded = await open.load();
    // The rest of the page is still worth showing without them.
    await problems
      .load()
      .catch((error) => console.error("Error reading the problems:", error));
    return loaded;
  };

  let flashing = $state(manages && page.url.searchParams.get("open") === "flash");
  const role = $derived($siteUser?.role ?? UserRoles.BLOCKED);
  const counts = $derived.by((): Record<string, number> => {
    if (!open.latest) return {};
    const { own, others } = forDevice(
      open.forwarders,
      open.device,
      open.sensors.map(({ sensor }) => sensor),
    );
    return { sensors: open.sensors.length, forwarders: own.length + others.length };
  });
  const tabs = $derived(
    DEVICE_TABS.filter((tab) => role >= tab.role).map(({ path, label }) => ({
      href: `/devices/${device.id}${path && `/${path}`}`,
      label:
        counts[path] === undefined
          ? $_t(label)
          : `${$_t(label)} ${counts[path]}`,
    })),
  );
</script>

<Page
  title={open.device.name || $_t("Device")}
  back={{ href: "/devices", label: $_t("Devices") }}
  {tabs}
>
  {#snippet lead()}
    <span class="flex flex-wrap items-center gap-x-[18px] gap-y-1">
      <DeviceStatus device={open.device} problems={problems.open} />
      <span>
        {#if open.site}<a class="link text-ink" href="/sites/{open.site.id}"
            >{open.site.name}</a
          >,{/if}
        {$_t("{time} local time", {
          values: { time: timeIn(open.zone, $clock, $locale ?? undefined) },
        })}
      </span>
      {#if open.profile}
        {#if role >= UserRoles.USER_MANAGER}
          <a class="link text-ink" href="/admin/devices/{open.profile.id}"
            >{open.profile.name}</a
          >
        {:else}
          <span>{open.profile.name}</span>
        {/if}
      {/if}
    </span>
  {/snippet}
  {#snippet actions()}
    {#if isPlaced(open.device)}
      <Button href="/?device={device.id}">{$_t("Show on map")}</Button>
    {/if}
    {#if manages}
      <Button kind="main" onclick={() => (flashing = true)}
        >{$_t("Flash utilities")}</Button
      >
    {/if}
  {/snippet}
  {#if manages && !flashing}
    <UpdateNews
      name={open.device.name}
      update={open.update}
      onshow={() => (flashing = true)}
    />
  {/if}
  <DeviceProblems {problems} />
  <Loaded {load}>{@render children()}</Loaded>
</Page>

{#if manages}
  <Flash device={open.device} update={open.update} bind:open={flashing} />
{/if}
