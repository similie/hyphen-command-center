<script lang="ts">
  import { goto } from "$app/navigation";
  import Loaded from "$components/fleet/Loaded.svelte";
  import SiteForm from "$components/fleet/SiteForm.svelte";
  import { Toast } from "$components";
  import { Button, EmptyState, Panel, Status } from "$components/ui";
  import { Page } from "$layouts";
  import {
    _t,
    clock,
    DeviceModel,
    SiteModel,
    siteUser,
    t,
    UserRoles,
    type IDevice,
    type ISite,
  } from "$lib";
  import { allDevices, inSite } from "$lib/fleet";
  import { Problems } from "$lib/open-problems.svelte";
  import { isPlaced, neighbours, type Neighbours } from "$lib/places";
  import { needsLook } from "$lib/problems";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
  import { timeIn } from "$lib/time-zones";
  import { onMount } from "svelte";
  import { locale } from "svelte-i18n";

  /** Close enough to offer the site next door. */
  const NEXT_DOOR = 60;
  /** Further away than this doesn't help to decide where a device belongs. */
  const FAR = 500;
  const editable = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.MANAGER,
  );
  let creating = $state(false);
  let chosen = $state.raw<IDevice[]>([]);
  let moving = $state(false);

  const problems = new Problems();
  onMount(problems.follow);
  const troubled = $derived(needsLook(problems.list));
  const load = async () => {
    // The page is still useful without them.
    problems
      .load()
      .catch((error) => console.error("Error reading the problems:", error));
    const [sites, devices] = await Promise.all([
      new SiteModel().all(),
      allDevices(),
    ]);
    const known = sites.map((site) => ({
      site,
      devices: inSite(devices, site.id),
    }));
    const loose = devices.filter(
      ({ site }) => !sites.some(({ id }) => id === site),
    );
    return { sites: known, loose, groups: neighbours(loose, known) };
  };

  const online = (device: IDevice) => {
    const profile = $DeviceProfileStore.find(({ id }) => id === device.profile);
    return DeviceModel.isOnline(device.lastTouched, profile?.offline || 15);
  };
  const offline = (device: IDevice) => !!device.lastTouched && !online(device);

  const names = (devices: IDevice[]) =>
    new Intl.ListFormat($locale ?? undefined).format(
      devices.map(({ name }) => name),
    );
  const where = ({ devices, span, near }: Neighbours) => {
    const values = { km: Math.max(1, Math.round(span)) };
    const own =
      devices.length > 1
        ? $_t("Within {km, number} km of each other", { values })
        : isPlaced(devices[0])
          ? $_t("On its own")
          : $_t("No location set");
    if (!near || near.km > FAR) return own;
    const next = $_t("{km, number} km from {site}", {
      values: { km: Math.round(near.km), site: near.site.name },
    });
    return `${own}, ${next}`;
  };

  const put = async (devices: IDevice[], site: ISite) => {
    const api = new DeviceModel();
    await Promise.all(
      devices.map(({ id }) => api.put(id as string, { site: site.id as string })),
    );
  };
  const join = async (
    devices: IDevice[],
    site: ISite,
    again: () => Promise<void>,
  ) => {
    moving = true;
    try {
      await put(devices, site);
      Toast.success(t("Added to {name}", { values: { name: site.name } }));
    } catch (error) {
      console.error("Error adding devices to a site:", error);
      Toast.error(t("Not every device was added. Try again in a moment."));
    }
    await again();
    moving = false;
  };
  const start = (devices: IDevice[] = []) => {
    chosen = devices;
    creating = true;
  };
  const created = async (site: ISite) => {
    try {
      await put(chosen, site);
    } catch (error) {
      console.error("Error adding devices to a new site:", error);
      Toast.error(
        t("The site was created, but not every device was added to it."),
      );
    }
    goto(`/sites/${site.id}`);
  };
</script>

<Page title={$_t("Sites")}>
  {#snippet lead()}
    {$_t(
      "A site groups devices that belong together, such as a river, a farm or a city. It has its own time zone and notes.",
    )}
  {/snippet}
  {#snippet actions()}
    {#if editable}
      <Button kind="main" onclick={() => start()}>{$_t("Create a site")}</Button>
    {/if}
  {/snippet}

  <Loaded {load}>
    {#snippet children({ sites, loose, groups }, again)}
      <div class="grid gap-5">
        {#if loose.length && (editable || sites.length)}
          <Panel title={$_t("Without a site")} flush>
            {#snippet aside()}
              <span class="text-[13px]/5 text-muted"
                >{$_t("{count, plural, one {# device} other {# devices}}", {
                  values: { count: loose.length },
                })}</span
              >
            {/snippet}
            <ul class="divide-y divide-hairline">
              {#each groups as group (group.devices[0].id)}
                {@const near =
                  group.near && group.near.km < NEXT_DOOR
                    ? group.near.site
                    : undefined}
                <li class="item">
                  <div class="min-w-0">
                    <h3>{names(group.devices)}</h3>
                    <p class="text-[13px]/5 text-muted">{where(group)}</p>
                  </div>
                  {#if editable}
                    <div class="flex flex-wrap gap-2.5">
                      {#if near}
                        <Button
                          disabled={moving}
                          onclick={() => join(group.devices, near, again)}
                          >{$_t("Add to {name}", {
                            values: { name: near.name },
                          })}</Button
                        >
                      {/if}
                      <Button onclick={() => start(group.devices)}
                        >{group.devices.length > 1
                          ? $_t("Create a site from these")
                          : $_t("Create a site from this")}</Button
                      >
                    </div>
                  {/if}
                </li>
              {/each}
            </ul>
          </Panel>
        {/if}

        <Panel flush>
          {#if sites.length}
            <ul class="divide-y divide-hairline">
              {#each sites as { site, devices } (site.id)}
                {@const quiet = devices.filter(offline).length}
                {@const needing = devices.filter(
                  (device) => online(device) && troubled.has(String(device.id)),
                ).length}
                <li class="item">
                  <div class="min-w-0">
                    <h3>
                      <a href="/sites/{site.id}" class="link">{site.name}</a>
                    </h3>
                    <p class="text-[13px]/5 text-muted">
                      {$_t("{time} local, {zone}", {
                        values: {
                          time: timeIn(site.timezone, $clock, $locale ?? undefined),
                          zone: site.timezone.replaceAll("_", " "),
                        },
                      })}
                    </p>
                    <p class="mt-2 flex flex-wrap gap-x-[18px] gap-y-1 text-sm">
                      {#if devices.length}
                        <span class="text-muted"
                          >{$_t("Online")}
                          <b class="font-medium text-ink"
                            >{$_t("{online} of {total}", {
                              values: {
                                online: devices.filter(online).length,
                                total: devices.length,
                              },
                            })}</b
                          ></span
                        >
                        {#if quiet}
                          <Status kind="offline"
                            >{$_t("{count} offline", {
                              values: { count: quiet },
                            })}</Status
                          >
                        {/if}
                        {#if needing}
                          <Status kind="attention"
                            >{$_t(
                              "{count, plural, one {# needs} other {# need}} a look",
                              { values: { count: needing } },
                            )}</Status
                          >
                        {/if}
                      {:else}
                        <span class="text-muted"
                          >{$_t("No devices here yet.")}</span
                        >
                      {/if}
                    </p>
                  </div>
                  <div class="flex flex-wrap gap-2.5">
                    {#if devices.some(isPlaced)}
                      <Button href="/?site={site.id}"
                        >{$_t("Show on map")}<span class="sr-only"
                          >&nbsp;{site.name}</span
                        ></Button
                      >
                    {/if}
                    <Button href="/sites/{site.id}"
                      >{$_t("Open")}<span class="sr-only"
                        >&nbsp;{site.name}</span
                      ></Button
                    >
                  </div>
                </li>
              {/each}
            </ul>
          {:else}
            <EmptyState
              title={$_t("No sites yet")}
              text={$_t(
                "Sites are optional. They help once you have devices in more than one place, or want them to share a time zone.",
              )}
            >
              {#snippet actions()}
                {#if editable}
                  <Button kind="main" onclick={() => start()}
                    >{$_t("Create a site")}</Button
                  >
                {/if}
              {/snippet}
            </EmptyState>
          {/if}
        </Panel>
      </div>
    {/snippet}
  </Loaded>
</Page>

<SiteForm bind:open={creating} onsaved={created} />
