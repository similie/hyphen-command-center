<script lang="ts">
  import { Button } from "$components/ui";
  import { _t, clock, DeviceConfigActionType, DeviceModel, t } from "$lib";
  import { isOpen, stageOf } from "$lib/commands";
  import { Editing, whyNot } from "$lib/editing.svelte";
  import { openDevice } from "$lib/open-device.svelte";
  import { inDegrees, isPlaced } from "$lib/places";
  import { GET_POSITION, heightOf, measured, searchOf } from "$lib/position";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  import PositionState from "./PositionState.svelte";
  /** Where the device is, and for devices with GPS a way to ask them. */
  const open = openDevice();
  const device = $derived(open.device);
  const place = $derived(measured(device));
  const height = $derived(heightOf(device));
  const finds = $derived(
    open.manages && !!open.registration?.functions.includes(GET_POSITION),
  );
  const metres = (value: number, digits: number, locale?: string) =>
    new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "meter",
      maximumFractionDigits: digits,
    }).format(value);
  const HOUR = 60 * 60 * 1000;
  const last = $derived(open.commands.find((one) => one.actionName === GET_POSITION));
  const recent = $derived(
    finds && last && $clock - +new Date(last.createdAt as unknown as string) < HOUR
      ? last
      : undefined,
  );
  const waits = $derived.by(() => {
    if (!recent) return false;
    const stage = stageOf(recent, $clock);
    const search = searchOf({ stage, sentAt: recent.sentAt }, open.heartbeat, $clock);
    return search ? search === "looking" : isOpen(stage);
  });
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

  /** What GPS said from too few satellites, as long as nobody decided about it. */
  const rough = $derived(height?.byGps ? undefined : place?.rough);
  let accepting = $state(false);
  const accept = async () => {
    accepting = true;
    problem = "";
    const editing = new Editing(new DeviceModel(), { ...device });
    if (!(await editing.save({ elevation: rough })))
      problem = editing.clash
        ? t("Someone else changed the elevation. This is the newest one.")
        : editing.problem;
    if (!editing.problem)
      await open.load().catch((error) => console.error("Error reading the device:", error));
    accepting = false;
  };
</script>

<div class="min-w-0">
  <dt class="text-[13px]/5 text-muted">{$_t("Location")}</dt>
  <dd>
    <span class="font-medium break-words"
      >{isPlaced(device) ? inDegrees(device) : $_t("Not set")}</span
    >
    {#if height}
      <span class="block font-medium"
        >{height.byGps
          ? $_t("About {height} above the sea", {
              values: { height: metres(height.metres, 0, $locale ?? undefined) },
            })
          : $_t("{height} above the sea", {
              values: { height: metres(height.metres, 2, $locale ?? undefined) },
            })}</span
      >
    {/if}
    {#if height?.measured !== undefined}
      <p class="text-[13px]/5 text-muted">
        {$_t("GPS says about {height}", {
          values: { height: metres(height.measured, 0, $locale ?? undefined) },
        })}
      </p>
    {/if}
    {#if rough !== undefined}
      <p class="text-[13px]/5 text-muted">
        {$_t(
          "GPS says about {height}, from only {count} satellites. That can be off by tens of metres.",
          {
            values: {
              height: metres(rough, 0, $locale ?? undefined),
              count: place?.satellites ?? 0,
            },
          },
        )}
      </p>
      {#if open.manages && !height}
        <Button kind="text" busy={accepting} onclick={accept}
          >{$_t("Use this elevation")}</Button
        >
      {/if}
    {:else if place && !height && place.elevation === undefined}
      <p class="text-[13px]/5 text-muted">
        {$_t("No elevation. That needs more satellites, outdoors with a view of the sky.")}
      </p>
    {/if}
    {#if place}
      <p class="text-[13px]/5 text-muted">
        {place.satellites && rough === undefined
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
