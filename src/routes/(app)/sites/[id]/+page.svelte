<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Toast } from "$components";
  import Loaded from "$components/fleet/Loaded.svelte";
  import ReadingValue from "$components/fleet/ReadingValue.svelte";
  import SiteForm from "$components/fleet/SiteForm.svelte";
  import SiteReadings from "$components/fleet/SiteReadings.svelte";
  import DeviceStatus from "$components/models/current/devices/DeviceStatus.svelte";
  import { Button, EmptyState, Field, Panel } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import {
    _t,
    clock,
    DeviceModel,
    HighlightModel,
    isUUID,
    SensorModel,
    SiteModel,
    siteUser,
    t,
    UserRoles,
    type IDevice,
  } from "$lib";
  import { allDevices, inSite } from "$lib/fleet";
  import { mainReading, readingsOf } from "$lib/highlights";
  import { Problems } from "$lib/open-problems.svelte";
  import { distance, isPlaced, middle } from "$lib/places";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
  import { offsetIn, timeIn } from "$lib/time-zones";
  import { onMount } from "svelte";
  import { locale } from "svelte-i18n";

  const id = $derived(page.params.id as string);
  const back = $derived({ href: "/sites", label: $_t("Sites") });
  const editable = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.MANAGER,
  );
  let changing = $state(false);
  let moving = $state(false);
  let picked = $state("");

  const problems = new Problems();
  onMount(problems.follow);
  const load = async () => {
    // The page is still useful without them.
    problems
      .load()
      .catch((error) => console.error("Error reading the problems:", error));
    const [sites, devices, latest, highlights, sensors] = await Promise.all([
      new SiteModel().all(),
      allDevices(),
      // Somebody can type anything as an address.
      isUUID(id) ? new DeviceModel().latest({ site: id }) : [],
      new HighlightModel().all(),
      new SensorModel().find().fetch(),
    ]);
    const site = sites.find((one) => one.id === id);
    const at = middle(inSite(devices, id));
    const away = (device: IDevice) =>
      at && isPlaced(device) ? distance(device, at) : Infinity;
    const nameOf = (device: IDevice) =>
      sites.find((one) => one.id === device.site)?.name;
    return {
      site,
      highlights,
      here: latest.map((one) => {
        const readings = readingsOf(one, highlights, one.message?.content);
        return {
          ...one,
          readings,
          main: mainReading(readings, one.device.meta?.mainReading),
          sensorNames: [
            ...new Set(
              one.sensors.map(
                ({ sensor }) => sensors.find((s) => s.id === sensor)?.name ?? "",
              ),
            ),
          ].filter(Boolean),
        };
      }),
      loose: devices
        .filter((device) => !nameOf(device))
        .map((device) => ({ device, km: away(device) }))
        .sort((a, b) => a.km - b.km),
      elsewhere: devices
        .filter((device) => device.site !== id && nameOf(device))
        .map((device) => ({ device, site: nameOf(device)! }))
        .sort((a, b) => a.site.localeCompare(b.site)),
    };
  };

  /** Devices don't need sensors here: many just send what they measure. */
  const kindOf = ({ profile }: IDevice) =>
    $DeviceProfileStore.find(({ id }) => id === profile)?.name;
  const list = (words: string[]) =>
    new Intl.ListFormat($locale ?? undefined).format(words);

  const place = async (
    device: Pick<IDevice, "id" | "name">,
    site: string | null,
    again: () => Promise<void>,
  ) => {
    moving = true;
    const values = { name: device.name };
    try {
      await new DeviceModel().put(device.id as string, { site });
      Toast.success(
        site
          ? t("{name} is in this site now", { values })
          : t("{name} has no site now", { values }),
        5000,
      );
    } catch (error) {
      console.error("Error moving a device:", error);
      Toast.error(t("{name} was not moved. Try again in a moment.", { values }));
    }
    picked = "";
    await again();
    moving = false;
  };
</script>

{#key id}
  <Loaded {load}>
    {#snippet children({ site, here, highlights, loose, elsewhere }, again)}
      {#if !site}
        <Page title={$_t("There is no such site")} {back}>
          <Panel>
            <EmptyState
              title={$_t("This site was deleted, or the address is wrong")}
              text={$_t("The devices that were in it are still there.")}
            >
              {#snippet actions()}
                <Button href="/sites">{$_t("All sites")}</Button>
              {/snippet}
            </EmptyState>
          </Panel>
        </Page>
      {:else}
        <Page title={site.name} {back}>
          {#snippet lead()}
            {$_t("{time} local time.", {
              values: {
                time: timeIn(site.timezone, $clock, $locale ?? undefined),
              },
            })}
            {here.length
              ? $_t("{count, plural, one {# device.} other {# devices.}}", {
                  values: { count: here.length },
                })
              : $_t("No devices here yet.")}
          {/snippet}
          {#snippet actions()}
            {#if here.some(({ device }) => isPlaced(device))}
              <Button href="/?site={site.id}">{$_t("Show on map")}</Button>
            {/if}
            {#if editable}
              <Button onclick={() => (changing = true)}
                >{$_t("Edit site")}</Button
              >
            {/if}
          {/snippet}

          <Columns>
            {#snippet main()}
              <SiteReadings {site} {here} {highlights} />
              <Panel title={$_t("Devices here")} flush>
                {#if here.length}
                  <ul class="divide-y divide-hairline">
                    {#each here as one (one.device.id)}
                      <li class="item">
                        <div class="min-w-0">
                          <h3>
                            <a href="/devices/{one.device.id}" class="link"
                              >{one.device.name}</a
                            >
                          </h3>
                          <p class="text-[13px]/5 text-muted">
                            {list(one.sensorNames) ||
                              kindOf(one.device) ||
                              $_t("No sensors yet")}
                          </p>
                          <p
                            class="mt-2 flex flex-wrap gap-x-[18px] gap-y-1 text-sm"
                          >
                            <DeviceStatus
                              device={one.device}
                              problems={problems.of(one.device.id)}
                            />
                            {#if one.main && one.message}
                              <span class="text-muted"
                                >{one.main.label}
                                <b class="font-medium text-ink"
                                  ><ReadingValue reading={one.main} /></b
                                ></span
                              >
                            {/if}
                          </p>
                        </div>
                        {#if editable}
                          <Button
                            disabled={moving}
                            onclick={() => place(one.device, null, again)}
                            >{$_t("Take out")}<span class="sr-only"
                              >&nbsp;{one.device.name}</span
                            ></Button
                          >
                        {/if}
                      </li>
                    {/each}
                  </ul>
                {:else}
                  <p class="p-3.5 text-muted">
                    {loose.length || elsewhere.length
                      ? $_t("Add devices from the list beside this.")
                      : $_t("Create a device first, then add it here.")}
                  </p>
                {/if}
              </Panel>
            {/snippet}

            {#snippet side()}
              <Panel title={$_t("About")}>
                <dl class="grid grid-cols-2 gap-4">
                  <div>
                    <dt class="text-[13px]/5 text-muted">{$_t("Time zone")}</dt>
                    <dd>{site.timezone.replaceAll("_", " ")}</dd>
                  </div>
                  <div>
                    <dt class="text-[13px]/5 text-muted">
                      {$_t("Offset now")}
                    </dt>
                    <dd>{offsetIn(site.timezone, $clock)}</dd>
                  </div>
                </dl>
                <p
                  class="mt-4 whitespace-pre-line {site.notes
                    ? ''
                    : 'text-muted'}"
                >
                  {site.notes || $_t("No notes yet.")}
                </p>
              </Panel>

              {#if editable && loose.length}
                <Panel title={$_t("Add a device")} flush>
                  <ul
                    class="max-h-[420px] divide-y divide-hairline overflow-y-auto"
                    data-scroll
                  >
                    {#each loose as { device, km } (device.id)}
                      <li class="item">
                        <div class="min-w-0">
                          <h3>{device.name}</h3>
                          <p class="text-[13px]/5 text-muted">
                            {Number.isFinite(km)
                              ? $_t("{km, number} km away", {
                                  values: { km: Math.round(km) },
                                })
                              : $_t("No site")}
                          </p>
                        </div>
                        <Button
                          disabled={moving}
                          onclick={() => place(device, id, again)}
                          >{$_t("Add")}<span class="sr-only"
                            >&nbsp;{device.name}</span
                          ></Button
                        >
                      </li>
                    {/each}
                  </ul>
                </Panel>
              {/if}

              {#if editable && elsewhere.length}
                <Panel title={$_t("Move from another site")}>
                  <form
                    class="grid gap-3.5"
                    onsubmit={(event) => {
                      event.preventDefault();
                      const found = elsewhere.find(
                        ({ device }) => device.id === picked,
                      );
                      if (found) place(found.device, id, again);
                    }}
                  >
                    <Field label={$_t("Device")}>
                      {#snippet children(attributes)}
                        <select
                          {...attributes}
                          class="control"
                          bind:value={picked}
                          required
                        >
                          <option value="">{$_t("Choose a device")}</option>
                          {#each elsewhere as { device, site } (device.id)}
                            <option value={device.id}
                              >{site}: {device.name}</option
                            >
                          {/each}
                        </select>
                      {/snippet}
                    </Field>
                    <Button
                      type="submit"
                      class="justify-self-start"
                      disabled={!picked || moving}>{$_t("Move here")}</Button
                    >
                  </form>
                </Panel>
              {/if}
            {/snippet}
          </Columns>
        </Page>
        <SiteForm
          bind:open={changing}
          {site}
          devices={here.length}
          onsaved={again}
          onremoved={() => goto("/sites")}
        />
      {/if}
    {/snippet}
  </Loaded>
{/key}
