<script lang="ts">
  import { afterNavigate } from "$app/navigation";
  import { Button, Dialog, Field, Message } from "$components/ui";
  import { _t, Debounce, DeviceModel, type IDevice } from "$lib";

  let open = $state(false);
  let words = $state("");
  let found = $state<IDevice[]>();
  let failed = $state(false);
  let asked = 0;

  const search = async () => {
    const mine = ++asked;
    const contains = words.trim();
    try {
      const devices = await new DeviceModel()
        .find(
          contains
            ? {
                or: [
                  { name: { contains } },
                  { identity: { contains } },
                  { notes: { contains } },
                ],
              }
            : undefined,
        )
        .sort({ lastTouched: { direction: "DESC", nulls: "LAST" } })
        .limit(8)
        .fetch();
      // Answers can come back in another order than the questions.
      if (mine !== asked) return;
      found = devices;
      failed = false;
    } catch {
      if (mine === asked) failed = true;
    }
  };
  const later = new Debounce().bounce(search, 250);

  const show = () => {
    words = "";
    found = undefined;
    open = true;
    search();
  };
  afterNavigate(() => (open = false));
</script>

<Button onclick={show}>{$_t("Find a device")}</Button>

<Dialog bind:open title={$_t("Find a device")}>
  <Field label={$_t("Name, identity or notes")}>
    {#snippet children(field)}
      <!-- svelte-ignore a11y_autofocus -->
      <input
        {...field}
        type="search"
        class="control"
        autofocus
        autocomplete="off"
        bind:value={words}
        oninput={later}
      />
    {/snippet}
  </Field>
  <div class="mt-4 min-h-24" aria-live="polite">
    {#if failed}
      <Message kind="problem" title={$_t("The search did not work")}>
        {$_t("Your devices are not affected. Try again in a moment.")}
      </Message>
    {:else if found && !found.length}
      <p class="text-muted">{$_t("No device matches that.")}</p>
    {:else if found}
      <ul>
        {#each found as device (device.id)}
          <li class="border-b border-hairline last:border-0">
            <a
              href="/devices/{device.id}"
              class="flex min-h-12 flex-wrap items-center justify-between gap-x-4 rounded px-1 py-2 no-underline hover:bg-tint"
            >
              <span class="font-medium">{device.name}</span>
              <code class="text-muted">{device.identity}</code>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</Dialog>
