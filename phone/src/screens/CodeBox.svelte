<script lang="ts">
  import { Button, Dialog, Field } from "../ui";
  import { _t } from "$lib/i18n";
  import type { FieldVisit } from "../visit.svelte";
  /** Plays the box in which a real phone asks for the code. */
  let { visit }: { visit: FieldVisit } = $props();
  let code = $state("");
  const send = (typed: string) => {
    visit.typeCode(typed);
    code = "";
  };
</script>

<Dialog
  open={visit.asking}
  keep
  title={$_t("Bluetooth pairing")}
  onclose={() => visit.asking && send("")}
>
  <form
    class="grid gap-4"
    onsubmit={(event) => {
      event.preventDefault();
      send(code);
    }}
  >
    <p class="text-muted">
      {$_t("A real phone shows its own box here. The code is {code}.", {
        values: { code: visit.code },
      })}
    </p>
    <Field label={$_t("Type the code")}>
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          inputmode="numeric"
          autocomplete="off"
          required
          bind:value={code}
        />
      {/snippet}
    </Field>
    <Button kind="main" type="submit" class="big">{$_t("Pair")}</Button>
  </form>
</Dialog>
