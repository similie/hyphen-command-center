<script lang="ts">
  import { Button } from "$components/ui";
  import { _t, clock, DeviceConfigActionType, t } from "$lib";
  import { stageOf } from "$lib/commands";
  import { whyNot } from "$lib/editing.svelte";
  import { openDevice } from "$lib/open-device.svelte";
  import { inDegrees, isPlaced } from "$lib/places";
  import { GET_POSITION, measured } from "$lib/position";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  import PositionState from "./PositionState.svelte";
  /** Where the device is, and for devices with GPS a way to ask them. */
  const open = openDevice();
  const device = $derived(open.device);
  const place = $derived(measured(device));
  const finds = $derived(
    open.manages && !!open.registration?.functions.includes(GET_POSITION),
  );
  const HOUR = 60 * 60 * 1000;
  const last = $derived(open.commands.find((one) => one.actionName === GET_POSITION));
  const recent = $derived(
    finds && last && $clock - +new Date(last.createdAt as unknown as string) < HOUR
      ? last
      : undefined,
  );
  const waits = $derived(
    !!recent && ["waiting", "sent", "repeating"].includes(stageOf(recent, $clock)),
  );
  let busy = $state(false);
  let problem = $state("");
  const find = async () => {
    busy = true;
    problem = "";
    try {
      await open.give(DeviceConfigActionType.FUNCTION, GET_POSITION);
    } catch (error) {
      console.error("Error asking a device for its place:", error);
      problem = whyNot(error, t("It was not sent. Try again in a moment."));
    }
    busy = false;
  };
</script>

<div class="min-w-0">
  <dt class="text-[13px]/5 text-muted">{$_t("Location")}</dt>
  <dd>
    <span class="font-medium break-words"
      >{isPlaced(device) ? inDegrees(device) : $_t("Not set")}</span
    >
    {#if place}
      <p class="text-[13px]/5 text-muted">
        {place.satellites
          ? $_t("Measured {ago} with {count} satellites", {
              values: {
                ago: ago(place.at, $clock, $locale ?? undefined),
                count: place.satellites,
              },
            })
          : $_t("Measured {ago}", {
              values: { ago: ago(place.at, $clock, $locale ?? undefined) },
            })}
      </p>
    {/if}
    {#if finds}
      <Button kind="text" busy={busy || waits} onclick={find}
        >{$_t("Find it by GPS")}</Button
      >
    {/if}
    {#if recent}
      <div class="text-[13px]/5" role="status"><PositionState command={recent} /></div>
    {/if}
    {#if problem}<p class="text-[13px]/5 text-offline" role="alert">{problem}</p>{/if}
  </dd>
</div>
