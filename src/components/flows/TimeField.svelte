<script lang="ts">
  import { Field } from "$components/ui";
  import { _t } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { inUnit, UNITS, type Unit } from "$lib/flows/values";
  /** A time as people say it. It is kept in seconds. */
  let {
    label,
    hint = "",
    seconds,
    onchange,
  }: {
    label: string;
    hint?: string;
    seconds: unknown;
    onchange: (seconds: number | undefined) => void;
  } = $props();
  const studio = useStudio();
  // 60 seconds are one minute, but not while somebody is typing "60".
  let unit = $state<Unit>(inUnit(seconds).unit);
  $effect.pre(() => {
    if (typeof seconds === "number" && seconds % UNITS[unit] && unit !== "seconds")
      unit = inUnit(seconds).unit;
  });
  const count = $derived(typeof seconds === "number" ? seconds / UNITS[unit] : "");
  const write = (text: string, of: Unit) => {
    unit = of;
    onchange(text.trim() ? Number(text) * UNITS[of] : undefined);
  };
</script>

<Field {label} {hint}>
  {#snippet children(attributes)}
    <div class="grid grid-cols-2 gap-2">
      <input
        {...attributes}
        class="control"
        type="number"
        min="0"
        step="any"
        disabled={!studio.editable}
        value={count}
        oninput={(event) => write(event.currentTarget.value, unit)}
      />
      <select
        class="control"
        aria-label={$_t("Unit of time")}
        disabled={!studio.editable}
        value={unit}
        onchange={(event) => write(String(count), event.currentTarget.value as Unit)}
      >
        <option value="seconds">{$_t("seconds")}</option>
        <option value="minutes">{$_t("minutes")}</option>
        <option value="hours">{$_t("hours")}</option>
      </select>
    </div>
  {/snippet}
</Field>
