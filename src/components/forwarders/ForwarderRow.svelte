<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Switch } from "$components/ui";
  import {
    _t,
    ForwardersModel,
    t,
    type IForwarders,
    type IForwarderTemplate,
    type IForwardMap,
  } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { targetAddress, targetName, tidyTarget } from "$lib/forwarders";
  /** One forwarder: what it runs on, and the way of a message through it. */
  let {
    forwarder,
    scope,
    templates,
    maps,
    onconfigure,
    href,
    onchanged,
  }: {
    forwarder: IForwarders;
    /** What it runs on, in words. */
    scope: string;
    templates: IForwarderTemplate[];
    maps: IForwardMap[];
    onconfigure?: () => void;
    /** Where it can be changed, when that isn't here. */
    href?: string;
    onchanged?: () => Promise<unknown>;
  } = $props();

  const template = $derived(
    templates.find(({ id }) => id === forwarder.template),
  );
  const names = $derived(
    (template?.mapIds ?? []).flatMap(
      (id) => maps.find((map) => map.id === id)?.name ?? [],
    ),
  );
  const targets = $derived(
    (forwarder.targets ?? []).map((target) => tidyTarget(target as any)),
  );
  let busy = $state(false);
  let on = $state(false);
  $effect.pre(() => {
    on = forwarder.enabled;
  });
  const turn = async (enabled: boolean) => {
    busy = true;
    const values = { name: forwarder.name };
    try {
      await new ForwardersModel().put(forwarder.id as string, { enabled });
      Toast.success(
        enabled ? t("{name} is on", { values }) : t("{name} is off", { values }),
        4000,
      );
    } catch (error) {
      console.error("Error turning a forwarder on or off:", error);
      Toast.error(whyNot(error, t("{name} was not changed. Try again in a moment.", { values })));
    }
    await onchanged?.();
    // Back to how it really is when it didn't work.
    on = forwarder.enabled;
    busy = false;
  };
</script>

{#snippet step(words: string)}
  <span
    class="max-w-full rounded-lg border border-hairline px-3 py-1.5 text-[13px]/5 font-medium break-words"
    >{words}</span
  >
{/snippet}

<li class="item">
  <div class="min-w-0 {forwarder.enabled ? '' : 'text-muted'}">
    <h2>{forwarder.name}</h2>
    <p class="text-[13px]/5 text-muted">{scope}</p>
    <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
      <code
        class="max-w-full rounded-lg border border-hairline px-3 py-1.5 text-[13px]/5 break-all"
        >{forwarder.topicPattern}</code
      >
      <span aria-hidden="true" class="h-px w-4 bg-border-strong"></span>
      {@render step(names.length ? names.join(", ") : $_t("Names unchanged"))}
      {#each targets as target, i (i)}
        <span aria-hidden="true" class="h-px w-4 bg-border-strong"></span>
        {@render step(targetName(target))}
      {/each}
    </div>
    {#each targets as target, i (i)}
      <p class="mt-2 text-[13px]/5 text-muted">
        <code class="break-all">{targetAddress(target)}</code>
      </p>
    {/each}
    {#if !template}
      <p class="mt-2 text-[13px]/5 text-warn">
        {$_t("Its template was deleted, so it sends nothing.")}
      </p>
    {/if}
  </div>
  <div class="flex items-center gap-3.5">
    {#if onconfigure}
      <Button onclick={onconfigure}
        >{$_t("Configure")}<span class="sr-only">&nbsp;{forwarder.name}</span
        ></Button
      >
      <Switch
        label={$_t("{name} is on", { values: { name: forwarder.name } })}
        hideLabel
        disabled={busy}
        bind:checked={on}
        onchange={turn}
      />
    {:else if href}
      <Button {href}
        >{$_t("Open")}<span class="sr-only">&nbsp;{forwarder.name}</span></Button
      >
    {:else if !forwarder.enabled}
      <span class="text-[13px]/5 text-muted">{$_t("Off")}</span>
    {/if}
  </div>
</li>
