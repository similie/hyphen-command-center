<script lang="ts">
  import { Button, Panel } from "$components/ui";
  import { _t, clock, DeviceConfigActionType, t } from "$lib";
  import { inWords, isOpen, stageOf } from "$lib/commands";
  import { whyNot } from "$lib/editing.svelte";
  import { openDevice } from "$lib/open-device.svelte";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  import CommandStatus from "./CommandStatus.svelte";
  /** What this device can be asked. An answer stays until the next one. */
  const open = openDevice();
  const type = DeviceConfigActionType.VARIABLE;
  const names = $derived([...new Set(open.registration?.variables)]);
  const asked = (name: string) =>
    open.commands.filter(
      (one) => one.actionType === type && one.actionName === name,
    );
  let busy = $state(false);
  let problem = $state("");
  const read = async (which: string[]) => {
    busy = true;
    problem = "";
    try {
      for (const name of which) await open.give(type, name);
    } catch (error) {
      console.error("Error asking for a variable:", error);
      problem = whyNot(error, t("It was not sent. Try again in a moment."));
    }
    busy = false;
  };
</script>

<Panel title={$_t("Variables")} flush>
  {#snippet aside()}
    {#if names.length > 1}
      <Button kind="text" {busy} onclick={() => read(names)}
        >{$_t("Read all")}</Button
      >
    {/if}
  {/snippet}
  {#if names.length}
    <ul class="divide-y divide-hairline">
      {#each names as name (name)}
        {@const about = open.descriptionOf(type, name)}
        {@const rows = asked(name)}
        {@const answer = rows.find(({ state }) => state === 1)}
        {@const last = rows[0]}
        <li class="grid gap-1 px-3.5 py-2.5">
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0">
              <h3><code class="text-[15px] font-normal break-all">{name}</code></h3>
              {#if about?.description}
                <p class="text-[13px]/5 text-muted">{about.description}</p>
              {/if}
            </div>
            <div class="flex flex-none items-center gap-3">
              {#if answer}
                <span class="text-right text-sm font-medium break-all"
                  >{inWords(about?.input, answer.value)}</span
                >
              {/if}
              <Button
                kind="text"
                busy={busy || (last && isOpen(stageOf(last, $clock)))}
                onclick={() => read([name])}
                >{$_t("Read")}<span class="sr-only">&nbsp;{name}</span></Button
              >
            </div>
          </div>
          {#if last && last !== answer}
            <p role="status"><CommandStatus command={last} when /></p>
          {:else if answer}
            <p class="text-[13px]/5 text-muted">
              {ago(
                (answer.sentAt ?? answer.createdAt) as unknown as string,
                $clock,
                $locale ?? undefined,
              )}
            </p>
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="px-3.5 py-4 text-muted">
      {open.registration
        ? $_t("This device registered without variables.")
        : $_t("Variables appear once the device has registered.")}
    </p>
  {/if}
  {#if problem}
    <p class="px-3.5 py-3 text-[13px]/5 text-offline" role="alert">{problem}</p>
  {/if}
</Panel>
