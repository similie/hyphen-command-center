<script lang="ts">
  import { Field, Panel } from "$components/ui";
  import { _t, DeviceModel, t } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { mainReading, ONLY_NAME } from "$lib/highlights";
  import { openDevice } from "$lib/open-device.svelte";
  /** The one value that stands for this device in lists. */
  const open = openDevice();
  const readings = $derived(open.readings);
  const automatic = $derived(mainReading(readings)?.label);
  type Choice = "mainReading" | "mapReading";
  const kept = (choice: Choice) => {
    const id = String(open.device.meta?.[choice] ?? "");
    const known = id === ONLY_NAME || readings.some((one) => one.id === id);
    return known ? id : "";
  };
  let busy = $state(false);
  let problem = $state("");
  const pick = async (choice: Choice, id: string) => {
    busy = true;
    problem = "";
    const api = new DeviceModel();
    try {
      // Something else can be in there, from someone else.
      const now = await api.find({ id: open.device.id } as any).fetchOne();
      const { [choice]: _before, ...others } = now?.meta ?? {};
      const meta = id ? { ...others, [choice]: id } : others;
      await api.put(open.device.id as string, { meta });
      open.device = { ...open.device, meta };
    } catch (error) {
      console.error("Error picking a reading:", error);
      problem = whyNot(error, t("Nothing was changed. Try again in a moment."));
    }
    busy = false;
  };
</script>

{#if readings.length}
  <Panel title={$_t("What stands out")}>
    <Field
      label={$_t("Main reading")}
      hint={$_t("Shown next to this device in lists, and first on its page.")}
    >
      {#snippet children(attributes)}
        <select
          {...attributes}
          class="control"
          disabled={busy}
          value={kept("mainReading")}
          onchange={(event) => pick("mainReading", event.currentTarget.value)}
        >
          <option value=""
            >{$_t("Automatic: {label}", {
              values: { label: automatic ?? "" },
            })}</option
          >
          {#each readings as { id, label } (id)}
            <option value={id}>{label}</option>
          {/each}
        </select>
      {/snippet}
    </Field>
    <div class="mt-4">
      <Field
        label={$_t("On the map")}
        hint={$_t("Shown next to its name on the Fleet page.")}
        error={problem}
      >
        {#snippet children(attributes)}
          <select
            {...attributes}
            class="control"
            disabled={busy}
            value={kept("mapReading")}
            onchange={(event) => pick("mapReading", event.currentTarget.value)}
          >
            <option value="">{$_t("The main reading")}</option>
            {#each readings as { id, label } (id)}
              <option value={id}>{label}</option>
            {/each}
            <option value={ONLY_NAME}>{$_t("Only its name")}</option>
          </select>
        {/snippet}
      </Field>
    </div>
  </Panel>
{/if}
