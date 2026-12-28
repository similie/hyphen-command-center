<script lang="ts">
  import { page } from "$app/state";
  import Loaded from "$components/fleet/Loaded.svelte";
  import { Button, EmptyState, Panel } from "$components/ui";
  import { Page } from "$layouts";
  import {
    _t,
    HighlightModel,
    SensorModel,
    SensorTypeName,
    siteUser,
    UserRoles,
  } from "$lib";
  import { currentLink } from "$lib/navigation";
  import { highlightsFrom } from "$lib/words";
  import { locale } from "svelte-i18n";

  const editable = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.USER_MANAGER,
  );
  const tabs = $derived(
    currentLink(page.url.pathname)?.tabs?.map((tab) => ({
      ...tab,
      label: $_t(tab.label),
    })),
  );

  const load = async () => {
    const [sensors, usage, highlights] = await Promise.all([
      new SensorModel().find().sort({ name: "ASC" }).fetch(),
      new SensorModel().usage(),
      new HighlightModel().all(),
    ]);
    return sensors.map((sensor) => ({
      sensor,
      devices: usage[sensor.id as string] ?? 0,
      names: [
        ...new Set(
          highlightsFrom(highlights, "sensor", sensor.id as string).map(
            ({ highlight, source }) => source.label ?? highlight.name,
          ),
        ),
      ],
    }));
  };
</script>

<Page title={$_t("Sensors")} {tabs}>
  {#snippet lead()}
    {$_t(
      "The sensors you can put on a device, in any mix. Highlights say what their values mean.",
    )}
  {/snippet}
  {#snippet actions()}
    {#if editable}
      <Button kind="main" href="/sensors/new">{$_t("Create a sensor")}</Button>
    {/if}
  {/snippet}

  <Loaded {load}>
    {#snippet children(list)}
      <Panel flush>
        {#if list.length}
          <ul class="divide-y divide-hairline">
            {#each list as { sensor, devices, names } (sensor.id)}
              <li class="item">
                <div class="min-w-0">
                  <h3>
                    <a href="/sensors/{sensor.id}" class="link">{sensor.name}</a>
                  </h3>
                  <p class="text-[13px]/5 text-muted">
                    <code>{sensor.identity}</code>, {$_t(
                      SensorTypeName[sensor.sensorType] ?? sensor.sensorType,
                    )}, {$_t(
                      "{count, plural, one {on # device} other {on # devices}}",
                      { values: { count: devices } },
                    )}
                  </p>
                  <p class="mt-2 text-sm text-muted">
                    {#if names.length}
                      {$_t("Highlights")}
                      <b class="font-medium text-ink"
                        >{new Intl.ListFormat($locale ?? undefined).format(
                          names,
                        )}</b
                      >
                    {:else}
                      {$_t("Nothing is highlighted yet.")}
                    {/if}
                  </p>
                </div>
                {#if editable}
                  <Button href="/sensors/{sensor.id}"
                    >{$_t("Configure")}<span class="sr-only"
                      >&nbsp;{sensor.name}</span
                    ></Button
                  >
                {/if}
              </li>
            {/each}
          </ul>
        {:else}
          <EmptyState
            title={$_t("No sensors yet")}
            text={$_t(
              "Describe a sensor once and you can put it on any device. Devices can also send readings without one.",
            )}
          >
            {#snippet actions()}
              {#if editable}
                <Button kind="main" href="/sensors/new"
                  >{$_t("Create a sensor")}</Button
                >
              {/if}
            {/snippet}
          </EmptyState>
        {/if}
      </Panel>
    {/snippet}
  </Loaded>
</Page>
