<script lang="ts">
  import { Field, Panel } from "$components/ui";
  import { _t, DeviceModel, t } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { mainReading } from "$lib/highlights";
  import { openDevice } from "$lib/open-device.svelte";
  /** The one value that stands for this device in lists. */
  const open = openDevice();
  const readings = $derived(open.readings);
  const automatic = $derived(mainReading(readings)?.label);
  const kept = $derived(String(open.device.meta?.mainReading ?? ""));
  const picked = $derived(readings.some(({ id }) => id === kept) ? kept : "");
  let busy = $state(false);
  let problem = $state("");
  const pick = async (id: string) => {
    busy = true;
    problem = "";
    const api = new DeviceModel();
    try {
      // Something else can be in there, from someone else.
      const now = await api.find({ id: open.device.id } as any).fetchOne();
      const { mainReading: _before, ...meta } = now?.meta ?? {};
      await api.put(open.device.id as string, {
        meta: id ? { ...meta, mainReading: id } : meta,
      });
      open.device = {
        ...open.device,
        meta: id ? { ...meta, mainReading: id } : meta,
      };
    } catch (error) {
      console.error("Error picking the main reading:", error);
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
      error={problem}
    >
      {#snippet children(attributes)}
        <select
          {...attributes}
          class="control"
          disabled={busy}
          value={picked}
          onchange={(event) => pick(event.currentTarget.value)}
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
  </Panel>
{/if}
