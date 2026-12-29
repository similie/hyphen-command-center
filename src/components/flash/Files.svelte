<script lang="ts">
  import { Button, Field } from "$components/ui";
  import { _t } from "$lib";
  import { PLACES, type FlashFile } from "$lib/flashing";
  import { addressIn, inHex } from "$lib/profiles";
  /** Files somebody built elsewhere, each with its place in the memory of the chip. */
  let {
    disabled = false,
    onflash,
  }: { disabled?: boolean; onflash: (files: FlashFile[]) => void } = $props();

  type Row = { id: number; place: string; other: string; data?: string; failed?: boolean };
  let next = 1;
  const row = (): Row => ({ id: next++, place: "", other: "" });
  let rows = $state<Row[]>([row()]);
  const at = ({ place, other }: Row) =>
    place === "" ? undefined : addressIn(place === "other" ? other : place);
  const files = $derived(
    rows.flatMap((one) => {
      const address = at(one);
      return one.data && address !== undefined ? [{ address, data: one.data }] : [];
    }),
  );

  const choose = async (one: Row, file?: File) => {
    one.data = undefined;
    one.failed = false;
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let data = "";
      // In parts: a function takes only so many arguments at once.
      for (let i = 0; i < bytes.length; i += 8192) {
        data += String.fromCharCode(...bytes.subarray(i, i + 8192));
      }
      one.data = data;
    } catch (error) {
      console.error("Error reading a firmware file:", error);
      one.failed = true;
    }
  };
</script>

<form
  class="grid gap-5"
  onsubmit={(event) => {
    event.preventDefault();
    onflash($state.snapshot(files));
  }}
>
  <p class="text-muted">
    {$_t("For boards with an ESP32. A file in the wrong place can stop the board from starting until it is flashed again.")}
  </p>
  {#each rows as one, i (one.id)}
    <fieldset class="grid items-start gap-3 rounded-lg border border-hairline p-3.5 min-[560px]:grid-cols-2">
      <legend class="sr-only">{$_t("File {number}", { values: { number: i + 1 } })}</legend>
      <Field label={$_t("File")} error={one.failed ? $_t("This file could not be read.") : ""}>
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="control file"
            type="file"
            accept=".bin"
            required
            {disabled}
            onchange={(event) => choose(one, event.currentTarget.files?.[0])}
          />
        {/snippet}
      </Field>
      <Field label={$_t("Place in the memory")}>
        {#snippet children(attributes)}
          <select {...attributes} class="control" required {disabled} bind:value={one.place}>
            <option value="" disabled>{$_t("Choose a place")}</option>
            {#each PLACES as { address, name } (address)}
              <option value={inHex(address)}>{$_t(name)}, {inHex(address)}</option>
            {/each}
            <option value="other">{$_t("Another address")}</option>
          </select>
        {/snippet}
      </Field>
      {#if one.place === "other"}
        <Field label={$_t("Address")} hint={$_t("In hex, such as 0x10000.")}>
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control"
              required
              pattern="(0x)?[0-9A-Fa-f]+"
              {disabled}
              bind:value={one.other}
            />
          {/snippet}
        </Field>
      {/if}
      {#if rows.length > 1}
        <div class="min-[560px]:col-span-2">
          <Button kind="text" {disabled} onclick={() => (rows = rows.filter(({ id }) => id !== one.id))}
            >{$_t("Leave this file out")}</Button
          >
        </div>
      {/if}
    </fieldset>
  {/each}
  <div class="flex flex-wrap gap-2.5">
    <Button kind="main" type="submit" disabled={disabled || files.length !== rows.length}
      >{$_t("Flash these files")}</Button
    >
    <Button {disabled} onclick={() => rows.push(row())}>{$_t("Add a file")}</Button>
  </div>
</form>
