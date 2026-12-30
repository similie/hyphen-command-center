<script lang="ts">
  import { DestroyModelModal, Toast } from "$components";
  import { Button, Field, Panel, Switch } from "$components/ui";
  import {
    _t,
    AgentRulesModel,
    MOST_LOOKS,
    MOST_ORDERS,
    t,
    type AgentRules,
  } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  /** What holds for every agent of this install, whoever connected it. */
  let {
    rules,
    editable,
    ondone,
  }: {
    rules: AgentRules;
    /** Only for an admin. Others see how it is set. */
    editable: boolean;
    ondone: () => Promise<unknown>;
  } = $props();
  const id = $props.id();

  let control = $state(rules.control);
  let orders = $state<number | null>(rules.orders);
  let looks = $state<number | null>(rules.looks);
  let asking = $state(false);
  let busy = $state(false);
  const changed = $derived(orders !== rules.orders || looks !== rules.looks);

  let known = rules;
  $effect(() => {
    if (rules === known) return;
    // Somebody else may have changed them. What is being typed here stays.
    control = rules.control;
    if (orders === known.orders) orders = rules.orders;
    if (looks === known.looks) looks = rules.looks;
    known = rules;
  });

  const change = async (values: Partial<AgentRules>, said: string) => {
    busy = true;
    try {
      await new AgentRulesModel().change(values);
      Toast.success(said, 4000);
    } catch (error) {
      console.error("Error changing what holds for agents:", error);
      Toast.error(whyNot(error, t("It was not saved. Try again in a moment.")));
      control = rules.control;
    }
    await ondone().catch(() => {});
    busy = false;
  };
</script>

<Panel title={$_t("For all agents")}>
  <div class="grid gap-4">
    {#if editable}
      <Switch
        label={$_t("Agents can reach devices")}
        hint={$_t(
          "Then they can ask a device for a variable, and run the functions that their connection may run. Off, they only look at what Hyphen knows.",
        )}
        bind:checked={control}
        disabled={busy}
        onchange={(on) => {
          if (on) asking = true;
          else change({ control: false }, t("Saved. Agents only look now"));
        }}
      />
      <form
        {id}
        class="grid items-end gap-4 border-t border-hairline pt-4 min-[620px]:grid-cols-[1fr_1fr_auto]"
        onsubmit={(event) => {
          event.preventDefault();
          change({ orders: orders!, looks: looks! }, t("Saved"));
        }}
      >
        <Field label={$_t("Orders to devices in a minute, for each agent")}>
          {#snippet children(field)}
            <input
              {...field}
              class="control"
              type="number"
              min="1"
              max={MOST_ORDERS}
              required
              bind:value={orders}
            />
          {/snippet}
        </Field>
        <Field label={$_t("Questions in a minute, for each agent")}>
          {#snippet children(field)}
            <input
              {...field}
              class="control"
              type="number"
              min="1"
              max={MOST_LOOKS}
              required
              bind:value={looks}
            />
          {/snippet}
        </Field>
        <Button type="submit" {busy} disabled={!changed}>{$_t("Save")}</Button>
      </form>
    {:else}
      <p>
        {rules.control
          ? $_t("Agents can reach devices, as far as their connection may.")
          : $_t("Agents only look at what Hyphen knows. An admin can let them reach devices.")}
      </p>
      <p class="text-[13px]/5 text-muted">
        {$_t(
          "Each agent can give {orders} orders to devices in a minute, and ask {looks} questions. Only an admin changes this.",
          { values: { orders: rules.orders, looks: rules.looks } },
        )}
      </p>
    {/if}
  </div>
</Panel>
<DestroyModelModal
  bind:open={asking}
  title={$_t("Let agents reach devices?")}
  body={$_t(
    "Each agent then does what its connection may do. Mark the functions that are safe first, under Functions.",
  )}
  btnText="Let them"
  onCancel={() => (control = rules.control)}
  onDestroy={() => change({ control: true }, t("Saved. Agents can reach devices now"))}
/>
