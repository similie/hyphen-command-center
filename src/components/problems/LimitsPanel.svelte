<script lang="ts">
  import { Field, Panel, Switch } from "$components/ui";
  import { _t } from "$lib";
  import { TITLES, type LimitsForm } from "$lib/problems";
  /** When a device of this profile has a problem, and where its values are. */
  let { limits = $bindable() }: { limits: LimitsForm } = $props();

  /** The usual scale, or the unit of another parameter. */
  const withUnit = (text: string, { key, unit }: { key: string; unit: string }, usual: string) => {
    const shown = key.trim() ? unit.trim() : usual;
    return shown ? `${text}, ${shown}` : text;
  };
</script>

{#snippet number(label: string, get: () => number, set: (n: number) => void, whole = false, most?: number)}
  <Field {label}>
    {#snippet children(attributes)}
      <input
        {...attributes}
        class="control"
        type="number"
        required
        min={whole ? 1 : undefined}
        max={most}
        step={whole ? 1 : "any"}
        bind:value={get, set}
      />
    {/snippet}
  </Field>
{/snippet}
{#snippet place(of: { key: string; unit: string }, usual: string, unit: string)}
  <Field label={$_t("Parameter")}>
    {#snippet children(attributes)}
      <input
        {...attributes}
        class="control font-mono"
        placeholder={usual}
        maxlength="200"
        autocapitalize="off"
        autocomplete="off"
        spellcheck="false"
        bind:value={of.key}
      />
    {/snippet}
  </Field>
  {#if of.key.trim()}
    <Field label={$_t("Unit")}>
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          placeholder={unit}
          maxlength="10"
          bind:value={of.unit}
        />
      {/snippet}
    </Field>
  {/if}
{/snippet}

<Panel title={$_t("Device problems")}>
  <div class="grid gap-5 divide-y divide-hairline [&>*:not(:last-child)]:pb-5">
    <Switch
      label={$_t(TITLES.offline)}
      hint={$_t("After the minutes under Board and firmware.")}
      bind:checked={limits.offline.on}
    />
    <div class="grid gap-3">
      <Switch label={$_t(TITLES.battery)} bind:checked={limits.battery.on} />
      {#if limits.battery.on}
        <div class="grid grid-cols-2 items-start gap-3">
          {@render number(withUnit($_t("Below"), limits.battery, "%"), () => limits.battery.below, (n) => (limits.battery.below = n))}
          {@render number(withUnit($_t("Until it is back at"), limits.battery, "%"), () => limits.battery.until, (n) => (limits.battery.until = n))}
          {@render place(limits.battery, "pow.bat", "V")}
        </div>
        {#if limits.battery.until < limits.battery.below}
          <p class="text-[13px]/5 text-offline" role="alert">
            {$_t("A battery that recovers is above the limit.")}
          </p>
        {/if}
      {/if}
    </div>
    <div class="grid gap-3">
      <Switch label={$_t(TITLES.no_reading)} bind:checked={limits.no_reading.on} />
      {#if limits.no_reading.on}
        {@render number($_t("Empty readings in a row"), () => limits.no_reading.times, (n) => (limits.no_reading.times = n), true, 100)}
        <p class="text-[13px]/5 text-muted">
          {$_t("The highlights say which values mean no reading.")}
        </p>
      {/if}
    </div>
    <div class="grid gap-3">
      <Switch label={$_t(TITLES.signal)} bind:checked={limits.signal.on} />
      {#if limits.signal.on}
        <div class="grid grid-cols-2 items-start gap-3">
          {@render number(withUnit($_t("Below"), limits.signal, $_t("of 31")), () => limits.signal.below, (n) => (limits.signal.below = n))}
          {@render number($_t("For, minutes"), () => limits.signal.minutes, (n) => (limits.signal.minutes = n), true, 10_080)}
          {@render place(limits.signal, "cell.sig_q", "dBm")}
        </div>
      {/if}
    </div>
    <Switch
      label={$_t(TITLES.rolled_back)}
      hint={$_t("Only firmware that reports it can tell.")}
      bind:checked={limits.rolled_back.on}
    />
  </div>
  <p class="mt-5 text-[13px]/5 text-muted">
    {$_t(
      "An empty parameter is the one that HyphenOS sends. Other hardware can send its battery or signal in another one.",
    )}
  </p>
</Panel>
