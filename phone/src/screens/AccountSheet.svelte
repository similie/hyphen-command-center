<script lang="ts">
  import { Button, Dialog, Field, Message } from "../ui";
  import { _t } from "$lib/i18n";
  import { KEEP_DAYS } from "$lib/field/bag";
  import { ago } from "$lib/time-zones";
  import type { Account } from "../account.svelte";
  import type { FieldVisit } from "../visit.svelte";
  let {
    open = $bindable(false),
    account,
    visit,
  }: { open?: boolean; account: Account; visit: FieldVisit } = $props();
  const person = $derived(account.person!);
  let name = $state("");
  let password = $state("");
  let code = $state("");
  let asksCode = $state(false);
  let busy = $state(false);
  let problem = $state("");
  let leaving = $state(false);
  let dropping = $state("");

  const signIn = async (event: SubmitEvent) => {
    event.preventDefault();
    busy = true;
    problem = "";
    const answer = asksCode
      ? await account.typeCode(code)
      : await account.signIn(name, password);
    password = code = "";
    busy = false;
    if (answer === "code") asksCode = true;
    else problem = answer;
    if (!answer) asksCode = false;
  };
  const signOut = async () => {
    busy = true;
    await account.signOut();
    busy = false;
    leaving = open = false;
  };
</script>

<Dialog
  bind:open
  title={person.name}
  onclose={() => {
    leaving = false;
    dropping = "";
  }}
>
  <div class="grid gap-5">
    <p class="text-[15px] break-all text-muted">{account.address}</p>

    {#if account.signedOut}
      <form class="grid gap-4" onsubmit={signIn}>
        <h3>{$_t("Sign in again")}</h3>
        {#if asksCode}
          <Field label={$_t("The code from your email")} error={problem}>
            {#snippet children(attributes)}
              <input {...attributes} class="control" inputmode="numeric" autocomplete="one-time-code" required bind:value={code} />
            {/snippet}
          </Field>
        {:else}
          <Field label={$_t("Username or email")}>
            {#snippet children(attributes)}
              <input {...attributes} class="control" autocapitalize="off" autocomplete="username" spellcheck="false" required bind:value={name} />
            {/snippet}
          </Field>
          <Field label={$_t("Password")} error={problem}>
            {#snippet children(attributes)}
              <input {...attributes} class="control" type="password" autocomplete="current-password" required bind:value={password} />
            {/snippet}
          </Field>
        {/if}
        <Button kind="main" type="submit" class="big" {busy}>{$_t("Sign in")}</Button>
      </form>
    {/if}

    <section class="grid gap-3">
      <h3>{$_t("Visits on this phone")}</h3>
      {#each account.mine as { body, name: device, refused } (body.id)}
        <div class="grid gap-1 rounded-xl border border-hairline px-4 py-3">
          <p class="font-medium">{device}</p>
          <p class="text-[15px] text-muted">{ago(body.endedAt, visit.now)}</p>
          {#if refused}
            <p class="text-[15px] text-offline">
              {$_t("Command Center didn't take it: {reason}", {
                values: { reason: $_t(refused) },
              })}
            </p>
            {#if dropping === body.id}
              <p class="text-[15px]">{$_t("It is nowhere else. Remove it for good?")}</p>
              <div class="flex gap-2.5">
                <Button onclick={() => (dropping = "")}>{$_t("Keep it")}</Button>
                <Button kind="destructive" onclick={() => account.forget(body.id)}
                  >{$_t("Remove")}</Button
                >
              </div>
            {:else}
              <p>
                <Button kind="text" onclick={() => (dropping = body.id)}
                  >{$_t("Remove from this phone")}</Button
                >
              </p>
            {/if}
          {/if}
        </div>
      {:else}
        <p class="text-[15px] text-muted">{$_t("All of them were sent.")}</p>
      {/each}
      <p class="text-[15px] text-muted" role="status">
        {account.busy
          ? $_t("Sending and getting the newest")
          : !account.online
            ? $_t("There is no signal now.")
            : account.problem ||
              (account.syncedAt
                ? $_t("Up to date {when}", { values: { when: ago(account.syncedAt, visit.now) } })
                : "")}
      </p>
      {#if !account.signedOut}
        <Button class="big" busy={account.busy} disabled={!account.online} onclick={() => account.sync(true)}
          >{account.mine.length ? $_t("Send now") : $_t("Get the newest")}</Button
        >
      {/if}
    </section>

    <section class="grid gap-3 border-t border-hairline pt-4">
      {#if !account.signedOut && (account.stays || account.noCode)}
        <p class="text-[15px] text-muted">
          {account.stays
            ? $_t("This phone stays signed in until {days} days after its last contact.", {
                values: { days: KEEP_DAYS },
              })
            : $_t(
                "This phone has no code to unlock it, so it only stays signed in for an hour. Set one, then sign out and in again.",
              )}
        </p>
      {/if}
      <p class="text-[15px] text-muted">
        {$_t(
          "To pair without a signal, this phone keeps a key for each device in its secure storage. It forgets them when you sign out, or after {days} days without contact.",
          { values: { days: KEEP_DAYS } },
        )}
      </p>
      <Button
        class="big"
        onclick={() => {
          open = false;
          void visit.practise(true);
        }}>{$_t("Practice")}</Button
      >
      <a class="link flex min-h-11 items-center" href={account.address} target="_blank" rel="noreferrer"
        >{$_t("Open Command Center")}</a
      >
    </section>

    {#if leaving}
      <Message kind="warning" title={$_t("Sign out of this phone?")}>
        {$_t("Without a signal you can't sign in again.")}
        {#if account.mine.length || account.draft}
          {$_t("Your unsent visits stay on this phone until you sign in here again.")}
        {/if}
        {#snippet actions()}
          <Button onclick={() => (leaving = false)}>{$_t("Stay")}</Button>
          <Button kind="destructive" {busy} onclick={signOut}>{$_t("Sign out")}</Button>
        {/snippet}
      </Message>
    {:else}
      <Button class="big" onclick={() => (leaving = true)}>{$_t("Sign out")}</Button>
    {/if}
  </div>
</Dialog>
