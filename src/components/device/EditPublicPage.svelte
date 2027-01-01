<script lang="ts">
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { Toast } from "$components/toasts";
  import { Button, Drawer, Field, Message, Switch } from "$components/ui";
  import { _t, PublicPages, t } from "$lib";
  import { Refused } from "$lib/api/ellipsies/models/base";
  import { openDevice } from "$lib/open-device.svelte";
  import { MOST_READINGS, moved, type PageSettings } from "$lib/public-page";
  /** What people without an account see of this device. */
  let {
    settings,
    onsave,
    onclose,
  }: {
    settings: PageSettings;
    onsave: (kept: PageSettings) => void;
    onclose: () => void;
  } = $props();
  const id = $props.id();
  const open = openDevice();
  // As it was when the form opened.
  const before = { ...settings };

  let isOpen = $state(before.key ? before.open : true);
  let title = $state(before.title);
  let about = $state(before.about ?? "");
  // A new page starts with what has a graph, and somebody takes off what isn't for everybody.
  let chosen = $state(
    before.key
      ? before.readings.map(({ id, name = "" }) => ({ id, name }))
      : open.readings
          .filter(({ show }) => show !== "number")
          .slice(0, MOST_READINGS)
          .map(({ id }) => ({ id, name: "" })),
  );
  let busy = $state(false);
  let failed = $state("");
  let asking = $state(false);

  const device = String(open.device.id);
  const named = (id: string) => open.readings.find((one) => one.id === id);
  const others = $derived(
    open.readings.filter(({ id }) => !chosen.some((one) => one.id === id)),
  );
  /** A sensor that was taken off, or a highlight that is gone. The page does without. */
  const gone = $derived(chosen.filter(({ id }) => !named(id)));

  const save = async () => {
    busy = true;
    failed = "";
    try {
      const kept = await new PublicPages().keep(device, {
        open: isOpen,
        title: title.trim(),
        about: about.trim() || null,
        readings: chosen
          .filter(({ id }) => named(id))
          .map(({ id, name }) => ({ id, ...(name.trim() && { name: name.trim() }) })),
      });
      onsave(kept);
      Toast.success(
        kept.open ? t("The public page is open") : t("The public page is closed"),
        5000,
      );
      onclose();
    } catch (error) {
      console.error("Error saving a public page:", error);
      failed =
        (error instanceof Refused && error.message) ||
        t("The page is as it was. Try again in a moment.");
    }
    busy = false;
  };
  const renew = async () => {
    busy = true;
    try {
      onsave(await new PublicPages().newLink(device));
      Toast.success(t("The page has a new link. Print its code again."), 8000);
      onclose();
    } catch (error) {
      console.error("Error making a new link:", error);
      Toast.error(t("The link is the same as before. Try again in a moment."));
    }
    busy = false;
  };
  const small =
    "inline-flex size-11 flex-none items-center justify-center rounded-lg border border-hairline bg-raised text-ink hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-45";
</script>

{#snippet icon(path: string)}
  <svg viewBox="0 0 16 16" class="size-4" aria-hidden="true">
    <path
      d={path}
      class="fill-none stroke-current"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
{/snippet}

<Drawer open title={$_t("Public page")} {onclose}>
  <form
    {id}
    class="grid gap-5"
    onsubmit={(event) => {
      event.preventDefault();
      save();
    }}
  >
    <Switch
      label={$_t("Open for everybody with the link")}
      hint={$_t("Nobody has to sign in. The page never shows keys, settings, notes, the identity of the device or where it is on the map.")}
      bind:checked={isOpen}
    />
    <Field
      label={$_t("Title")}
      hint={$_t("In the language of the people who read it.")}
    >
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          required
          maxlength="80"
          bind:value={title}
        />
      {/snippet}
    </Field>
    <Field
      label={$_t("Text")}
      hint={$_t("What is measured here, and who to ask. Everybody can read it.")}
    >
      {#snippet children(attributes)}
        <textarea
          {...attributes}
          class="control"
          rows="4"
          maxlength="1000"
          bind:value={about}
        ></textarea>
      {/snippet}
    </Field>
    <fieldset class="grid min-w-0 gap-2.5">
      <legend class="mb-1.5 text-[13px]/[18px] text-muted"
        >{$_t("Values, in the order of the page")}</legend
      >
      <ol class="grid gap-2.5">
        {#each chosen as one, i (one.id)}
          {@const reading = named(one.id)}
          {#if reading}
            <li class="grid gap-2 rounded-lg border border-hairline p-3">
              <div class="flex items-center gap-2">
                <p class="min-w-0 flex-1 font-medium break-words">{reading.label}</p>
                <button
                  type="button"
                  class={small}
                  disabled={i === 0}
                  aria-label={$_t("Move {name} up", { values: { name: reading.label } })}
                  onclick={() => (chosen = moved(chosen, i, -1))}
                  >{@render icon("m3 10 5-5 5 5")}</button
                >
                <button
                  type="button"
                  class={small}
                  disabled={i === chosen.length - 1}
                  aria-label={$_t("Move {name} down", { values: { name: reading.label } })}
                  onclick={() => (chosen = moved(chosen, i, 1))}
                  >{@render icon("m3 6 5 5 5-5")}</button
                >
                <button
                  type="button"
                  class={small}
                  aria-label={$_t("Take {name} off the page", { values: { name: reading.label } })}
                  onclick={() => (chosen = chosen.filter(({ id }) => id !== one.id))}
                  >{@render icon("m4 4 8 8M12 4l-8 8")}</button
                >
              </div>
              <input
                class="control"
                maxlength="60"
                aria-label={$_t("What to call {name} on the page", { values: { name: reading.label } })}
                placeholder={$_t("Another name on the page, if you like")}
                bind:value={one.name}
              />
            </li>
          {/if}
        {/each}
      </ol>
      {#if gone.length}
        <p class="text-[13px]/5 text-muted">
          {$_t("{count, plural, one {One value is gone from this device, so the page does without it.} other {# values are gone from this device, so the page does without them.}}", { values: { count: gone.length } })}
        </p>
      {/if}
      {#if others.length && chosen.length < MOST_READINGS}
        <select
          class="control"
          aria-label={$_t("Add a value")}
          value=""
          onchange={(event) => {
            const { value } = event.currentTarget;
            if (value) chosen = [...chosen, { id: value, name: "" }];
            event.currentTarget.value = "";
          }}
        >
          <option value="">{$_t("Add a value")}</option>
          {#each others as one (one.id)}
            <option value={one.id}>{one.label}</option>
          {/each}
        </select>
      {:else if !open.readings.length}
        <p class="text-muted">
          {$_t("This device has no values with a meaning yet. Set them up under Highlights first.")}
        </p>
      {/if}
    </fieldset>
    {#if before.key}
      <div class="grid justify-items-start gap-1 border-t border-hairline pt-4">
        <Button kind="text" disabled={busy} onclick={() => (asking = true)}
          >{$_t("Make a new link")}</Button
        >
        <p class="text-[13px]/5 text-muted">
          {$_t("For when the link got to somebody who shouldn't have it.")}
        </p>
      </div>
    {/if}
    {#if failed}
      <Message kind="problem" title={$_t("This was not saved")}>{failed}</Message>
    {/if}
  </form>
  {#snippet footer()}
    <Button onclick={onclose}>{$_t("Cancel")}</Button>
    <Button
      kind="main"
      type="submit"
      form={id}
      {busy}
      disabled={!title.trim() || (isOpen && chosen.length === gone.length)}
      >{$_t("Save page")}</Button
    >
  {/snippet}
</Drawer>
<DestroyModelModal
  bind:open={asking}
  onDestroy={renew}
  title={$_t("Make a new link?")}
  body={$_t(
    "The link of now stops working, and so does every code that was printed with it. What you changed in this form isn't saved with it.",
  )}
  btnText="Make a new link"
/>
