<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Panel } from "$components/ui";
  import {
    _t,
    clock,
    DeviceRegistration,
    preferences,
    siteUser,
    t,
    UserRoles,
    type IDevice,
    type IDeviceProblem,
    type ISite,
  } from "$lib";
  import type { Problems } from "$lib/open-problems.svelte";
  import { lasted, said, tipsFor, TITLES } from "$lib/problems";
  import { ago, offsetIn, timeIn, zoneFor } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** One problem: what was seen, what to try and who looks at it. */
  let {
    problems,
    problem,
    device,
    site,
  }: {
    problems: Problems;
    problem: IDeviceProblem;
    device?: IDevice;
    site?: ISite;
  } = $props();

  const manages = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.MANAGER,
  );
  const mine = $derived(problem.takenBy === $siteUser?.uid);
  const zone = $derived(zoneFor(site?.timezone, $preferences.times));
  const started = $derived(+new Date(problem.startedAt));
  const what = $derived(said(problem, $clock, $locale ?? undefined));

  /** Some steps need a function that not every device has. */
  let functions = $state.raw<string[]>([]);
  $effect(() => {
    const identity = device?.identity;
    functions = [];
    if (!identity) return;
    let gone = false;
    new DeviceRegistration()
      .find({ identity })
      .sort({ createdAt: "DESC" })
      .limit(1)
      .fetchOne()
      .then(
        (found) => !gone && (functions = (found as any)?.functions ?? []),
        (error) => console.error("Error reading what the device can do:", error),
      );
    return () => (gone = true);
  });
  const tips = $derived(tipsFor(problem.kind, functions));

  let busy = $state(false);
  const change = async (what: (id: string) => Promise<void>) => {
    busy = true;
    try {
      await what(problem.id);
    } catch (error: any) {
      console.error("Error changing a problem:", error);
      Toast.error(
        error.message
          ? t(error.message)
          : t("That did not work. Try again in a moment."),
      );
      // Somebody else was first, or it ended.
      problems.load().catch(() => {});
    }
    busy = false;
  };
  const tab = $derived(
    { no_reading: "/sensors", battery: "/controls", rolled_back: "/controls" }[
      problem.kind as string
    ] ?? "",
  );
  const address = $derived(
    `/devices/${problem.device}${tab === "/controls" && !manages ? "" : tab}`,
  );
</script>

<Panel title={$_t(TITLES[problem.kind])}>
  <h3 class="text-xl/7 font-medium [overflow-wrap:anywhere]">
    {device?.name ?? "…"}
  </h3>
  <p class="mt-0.5 text-muted">{$_t(what.text, { values: what.values })}</p>
  <p class="mt-3 text-[13px]/5 text-muted">
    {$_t("Started {time} {zone}, {ago}.", {
      values: {
        time: timeIn(zone, started, $locale ?? undefined),
        zone: offsetIn(zone, started),
        ago: ago(started, $clock, $locale ?? undefined),
      },
    })}
    {#if problem.endedAt}
      {$_t("Lasted {time}.", {
        values: { time: lasted(problem, $locale ?? undefined) },
      })}
    {:else if problem.detail.again}
      {$_t(
        "{count, plural, one {It came back once within the hour.} other {It came back # times within the hour.}}",
        { values: { count: problem.detail.again } },
      )}
    {/if}
  </p>
  {#if !problem.endedAt}
    <h4 class="mt-5 text-sm font-medium">{$_t("What to try")}</h4>
    <ol class="mt-1.5 grid list-decimal gap-1.5 pl-5 text-sm/[22px]">
      {#each tips as tip (tip)}<li>{$_t(tip)}</li>{/each}
    </ol>
  {/if}
  {#if problem.takenName}
    <p class="mt-5 text-sm">
      {problem.endedAt
        ? $_t("{name} looked at it.", { values: { name: problem.takenName } })
        : $_t("{name} is on it, since {ago}.", {
            values: {
              name: problem.takenName,
              ago: ago(problem.takenAt!, $clock, $locale ?? undefined),
            },
          })}
    </p>
  {/if}
  <div class="mt-5 flex flex-wrap gap-2.5">
    {#if manages && !problem.endedAt}
      {#if !problem.takenBy}
        <Button kind="main" {busy} onclick={() => change(problems.take)}
          >{$_t("I'll take this")}</Button
        >
      {:else}
        <Button {busy} onclick={() => change(problems.release)}
          >{mine
            ? $_t("Hand it back")
            : $_t("Take {name} off it", {
                values: { name: problem.takenName ?? "" },
              })}</Button
        >
      {/if}
      {#if problem.kind === "rolled_back"}
        <Button {busy} onclick={() => change(problems.close)}
          >{$_t("Close it")}</Button
        >
      {/if}
    {/if}
    <Button href={address}>{$_t("Open device")}</Button>
  </div>
  {#if !problem.endedAt}
    <p class="mt-4 text-[13px]/5 text-muted">
      {problem.kind === "rolled_back"
        ? $_t("It closes at the next update that works.")
        : $_t("It closes by itself when the device recovers.")}
    </p>
  {/if}
</Panel>
