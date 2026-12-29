<script lang="ts">
  import { Button } from "$components/ui";
  import { _t, clock, type FlowLost, type IConnection } from "$lib";
  import { problemWords, titleOf } from "$lib/flows/words";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** One message that didn't get through: where it stopped, and why. */
  let {
    one,
    connections,
    busy,
    onagain,
    onlook,
  }: {
    one: FlowLost;
    connections: IConnection[];
    busy: boolean;
    onagain: () => void;
    onlook: () => void;
  } = $props();
  const to = $derived(connections.find(({ id }) => id === one.connection)?.name);
  const step = $derived(
    one.step ? titleOf({ settings: {}, ...one.step } as any) : $_t("A step that is gone"),
  );
  const from = $derived(one.device?.name || one.device?.identity || $_t("Several messages together"));
</script>

<li class="item">
  <div class="min-w-0">
    <h2 class="[overflow-wrap:anywhere]">{from}</h2>
    <p class="text-[13px]/5 [overflow-wrap:anywhere] text-offline">{problemWords(one.problem)}</p>
    <p class="mt-1 text-[13px]/5 [overflow-wrap:anywhere] text-muted">
      {one.flow.name} · {to && to !== step ? `${step}, ${to}` : step} · {ago(
        one.at,
        $clock,
        $locale ?? undefined,
      )}
    </p>
  </div>
  <div class="flex flex-wrap items-center gap-2.5">
    <Button onclick={onlook}>{$_t("Look at it")}<span class="sr-only">&nbsp;{from}</span></Button>
    <Button disabled={busy} onclick={onagain}
      >{$_t("Send again")}<span class="sr-only">&nbsp;{from}</span></Button
    >
  </div>
</li>
