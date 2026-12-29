<script lang="ts">
  import { Button, Panel, Status } from "$components/ui";
  import { _t, DeviceVisitModel } from "$lib";
  import { changesIn, verdictOf } from "$lib/field/history";
  import type { Visit } from "$lib/field/visit";
  import { openDevice } from "$lib/open-device.svelte";
  import { onMount } from "svelte";
  import { locale } from "svelte-i18n";
  /** Who was at this device with the phone app, and what they left for the next one. */
  const open = openDevice();
  let visits = $state.raw<Visit[]>();
  let failed = $state(false);
  let count = $state(1);

  const load = async () => {
    failed = false;
    try {
      visits = await new DeviceVisitModel().recent(String(open.device.id));
    } catch (error) {
      console.error("Error reading the visits:", error);
      failed = true;
    }
  };
  onMount(load);

  const when = (moment: string) =>
    new Intl.DateTimeFormat($locale ?? undefined, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: open.shownZone,
    }).format(new Date(moment));
</script>

<Panel title={$_t("Visits")} flush>
  {#if failed}
    <div class="grid justify-items-start gap-2.5 px-3.5 py-4">
      <p class="text-muted">{$_t("The visits did not load.")}</p>
      <Button onclick={load}>{$_t("Try again")}</Button>
    </div>
  {:else if !visits}
    <p class="px-3.5 py-4 text-muted">{$_t("Loading")}</p>
  {:else}
    <ul class="divide-y divide-hairline">
      {#each visits.slice(0, count) as visit (visit.id)}
        {@const verdict = verdictOf(visit)}
        {@const changes = changesIn(visit, (type, name) => open.descriptionOf(type, name))}
        <li class="grid gap-2 px-3.5 py-3.5">
          <div>
            <h3 class="text-[15px]">{visit.personName}</h3>
            <p class="text-[13px]/5 text-muted">
              <time datetime={visit.endedAt}>{when(visit.endedAt)}</time>
            </p>
          </div>
          {#if visit.note}
            <p class="text-sm/[22px] break-words whitespace-pre-line">{visit.note}</p>
          {/if}
          <p class="text-[13px]/5">
            {#if verdict === "ready"}
              <Status wrap kind="online">{$_t("Everything checked out")}</Status>
            {:else if verdict === "attention"}
              <Status wrap kind="attention"
                >{$_t("Something still needed attention when they left")}</Status
              >
            {:else}
              <Status wrap kind="new"
                >{$_t("The link ended before the device said how it was")}</Status
              >
            {/if}
          </p>
          {#if changes.length}
            <ul class="grid gap-1.5 text-[13px]/5">
              {#each changes as { what, text, isOpen }, i (i)}
                <li class="break-words">
                  <span class="font-medium">{what}</span>
                  <span class="block {isOpen ? 'text-warn' : 'text-muted'}"
                    >{$_t(text.id, { values: text.values })}</span
                  >
                </li>
              {/each}
            </ul>
          {/if}
        </li>
      {:else}
        <li class="px-3.5 py-4 text-muted">
          {$_t("Nobody visited it with the phone app yet.")}
        </li>
      {/each}
    </ul>
    {#if visits.length > count}
      <div class="border-t border-hairline p-3.5">
        <Button onclick={() => (count += 5)}>{$_t("Show earlier visits")}</Button>
      </div>
    {/if}
  {/if}
</Panel>
