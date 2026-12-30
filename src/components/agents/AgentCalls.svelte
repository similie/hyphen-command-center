<script lang="ts">
  import CommandStage from "$components/device/CommandStage.svelte";
  import { Button, Drawer, Message, Status } from "$components/ui";
  import {
    _t,
    AgentRulesModel,
    clock,
    DeviceConfigActionType,
    type AgentCall,
    type ListedAgent,
  } from "$lib";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** What one agent did, the newest first. */
  let { open = $bindable(false), agent }: { open?: boolean; agent?: ListedAgent } =
    $props();

  let calls = $state.raw<AgentCall[]>([]);
  let more = $state(false);
  let busy = $state(false);
  let failed = $state(false);
  let asked = 0;

  const load = async (before?: string) => {
    const mine = ++asked;
    [busy, failed] = [true, false];
    try {
      const page = await new AgentRulesModel().calls(agent!.uid, before);
      if (mine !== asked) return;
      calls = before ? [...calls, ...page.calls] : page.calls;
      more = page.more;
    } catch (error) {
      if (mine !== asked) return;
      console.error("Error loading what an agent did:", error);
      failed = true;
    }
    busy = false;
  };
  let was = false;
  $effect(() => {
    if (open === was) return;
    was = open;
    if (!open || !agent) return;
    calls = [];
    load();
  });

  /** What it asked for. Whether it was done is on the next lines. */
  const WORDS: Record<string, string> = {
    fleet_overview: "Fleet overview",
    find_devices: "Find devices",
    get_device: "One device",
    latest_values: "Latest values",
    get_payloads: "Payloads",
    list_orders: "Orders to devices",
    read_variable: "Read a variable",
    run_safe_function: "Run a safe function",
    run_function: "Run a function",
  };
  const isVariable = ({ order }: AgentCall) =>
    order?.actionType === DeviceConfigActionType.VARIABLE;
  /** What it asked about, such as a site. The device has a place of its own. */
  const about = ({ asked: { start: _start, device: name, ...rest }, device }: AgentCall) =>
    Object.values(device ? rest : { name, ...rest })
      .filter((value) => typeof value === "string")
      .join(" · ");
</script>

<Drawer
  bind:open
  title={$_t("What {name} did", { values: { name: agent?.name ?? "" } })}
>
  {#if failed}
    <Message kind="problem" title={$_t("This did not load")}>
      {#snippet actions()}
        <Button onclick={() => load(calls.at(-1)?.createdAt)}
          >{$_t("Try again")}</Button
        >
      {/snippet}
    </Message>
  {:else if !calls.length}
    <p class="text-muted" role="status">
      {busy ? $_t("Loading") : $_t("Nothing in the last 90 days.")}
    </p>
  {/if}
  {#if calls.length}
    <ul class="divide-y divide-hairline">
      {#each calls as call (call.id)}
        <li class="grid gap-0.5 py-2.5">
          <p class="text-sm break-words">
            {$_t(WORDS[call.tool] ?? call.tool)}
          </p>
          {#if call.device || call.order || about(call)}
            <p class="flex flex-wrap gap-x-2 text-[13px]/5 break-words text-muted">
              {#if call.device}
                <a class="link text-ink" href="/devices/{call.device.id}/controls"
                  >{call.device.name}</a
                >
              {/if}
              {#if call.order}
                <code class="text-ink">{call.order.actionName}</code>
                <span
                  >{((isVariable(call) ? call.order.value : call.order.data) ?? "").slice(
                    0,
                    80,
                  )}</span
                >
              {:else}
                <span class="min-w-0">{about(call)}</span>
              {/if}
            </p>
          {/if}
          {#if call.order}<CommandStage command={call.order} />{/if}
          {#if call.problem}
            <p class="text-[13px]/5">
              <Status kind="attention" wrap>{call.problem}</Status>
            </p>
          {/if}
          <p class="text-[13px]/5 text-muted">
            {ago(call.createdAt, $clock, $locale ?? undefined)}
          </p>
        </li>
      {/each}
    </ul>
    {#if more && !failed}
      <div class="border-t border-hairline pt-3.5">
        <Button {busy} onclick={() => load(calls.at(-1)!.createdAt)}
          >{$_t("Show older")}</Button
        >
      </div>
    {/if}
  {/if}
</Drawer>
