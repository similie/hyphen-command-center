<script lang="ts">
  import { Button, Field, Message } from "../ui";
  import { _t } from "$lib/i18n";
  import { KEEP_DAYS } from "$lib/field/bag";
  import type { Account } from "../account.svelte";
  /** Where the Command Center is, then who you are. */
  let { account, practise }: { account: Account; practise: () => void } = $props();

  let address = $state("");
  let name = $state("");
  let password = $state("");
  let code = $state("");
  let asksCode = $state(false);
  let busy = $state(false);
  let problem = $state("");

  const run = (work: () => Promise<string>) => async (event: SubmitEvent) => {
    event.preventDefault();
    busy = true;
    problem = "";
    const answer = await work();
    busy = false;
    if (answer === "code") asksCode = true;
    else problem = answer;
    if (!answer || answer === "code") password = "";
  };
  const step = $derived(
    !account.address
      ? "address"
      : asksCode
        ? "code"
        : account.person && !account.signedOut
          ? "waiting"
          : "person",
  );
</script>

<p class="pt-3 text-lg font-medium">Hyphen <span class="text-muted">{$_t("Field")}</span></p>

{#if step === "address"}
  <h1 tabindex="-1" class="outline-none!">{$_t("Which Command Center?")}</h1>
  <form class="grid gap-4" onsubmit={run(() => account.choose(address))}>
    <Field
      label={$_t("Its address")}
      hint={$_t("As you see it in your browser, such as hyphen.example.org")}
      error={problem}
    >
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          type="text"
          inputmode="url"
          autocapitalize="off"
          autocomplete="url"
          spellcheck="false"
          required
          bind:value={address}
        />
      {/snippet}
    </Field>
    <Button kind="main" type="submit" class="big" {busy}>{$_t("Continue")}</Button>
  </form>
{:else if step === "person"}
  <h1 tabindex="-1" class="outline-none!">{$_t("Sign in")}</h1>
  <p class="break-all text-muted">{account.address}</p>
  {#if account.person && !account.syncedAt}
    <Message title={$_t("Your devices are no longer on this phone")}>
      {$_t(
        "It had no contact with Command Center for {days} days, so it forgot them. Visits that weren't sent are still here.",
        { values: { days: KEEP_DAYS } },
      )}
    </Message>
  {/if}
  <form class="grid gap-4" onsubmit={run(() => account.signIn(name, password))}>
    <Field label={$_t("Username or email")}>
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          autocapitalize="off"
          autocomplete="username"
          spellcheck="false"
          required
          bind:value={name}
        />
      {/snippet}
    </Field>
    <Field label={$_t("Password")} error={problem}>
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          type="password"
          autocomplete="current-password"
          required
          bind:value={password}
        />
      {/snippet}
    </Field>
    <Button kind="main" type="submit" class="big" {busy}>{$_t("Sign in")}</Button>
  </form>
  <p>
    <Button
      kind="text"
      class="big"
      onclick={() => {
        problem = "";
        void account.leaveAddress();
      }}>{$_t("Another Command Center")}</Button
    >
  </p>
{:else if step === "code"}
  <h1 tabindex="-1" class="outline-none!">{$_t("Check your email")}</h1>
  <p class="text-muted">{$_t("We sent you a code. Type it here.")}</p>
  <form
    class="grid gap-4"
    onsubmit={run(async () => {
      const answer = await account.typeCode(code);
      code = "";
      if (!answer) asksCode = false;
      return answer;
    })}
  >
    <Field label={$_t("Code")} error={problem}>
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          inputmode="numeric"
          autocomplete="one-time-code"
          required
          bind:value={code}
        />
      {/snippet}
    </Field>
    <Button kind="main" type="submit" class="big" {busy}>{$_t("Sign in")}</Button>
  </form>
  <p>
    <Button
      kind="text"
      onclick={() => {
        asksCode = false;
        problem = "";
      }}>{$_t("Start again")}</Button
    >
  </p>
{:else if account.notAllowed}
  <h1 tabindex="-1" class="outline-none!">{$_t("This app is for people who work on devices")}</h1>
  <p class="text-muted">
    {$_t(
      "Your account can look, not change. Ask a user manager to make you a manager, or open Command Center in your browser.",
    )}
  </p>
  <Button class="big" onclick={() => account.signOut()}>{$_t("Sign out")}</Button>
{:else}
  <h1 tabindex="-1" class="outline-none!">{$_t("Getting your devices")}</h1>
  <p class="text-muted" role="status">
    {account.busy
      ? $_t("This takes a moment. After this you can work without a signal.")
      : account.problem ||
        $_t("There is no signal, and your devices aren't on this phone yet.")}
  </p>
  <Button class="big" busy={account.busy} onclick={() => account.sync()}
    >{$_t("Try again")}</Button
  >
  <Button class="big" onclick={() => account.signOut()}>{$_t("Sign out")}</Button>
{/if}

<section class="mt-4 grid gap-3 border-t border-hairline pt-5">
  <h2>{$_t("Just looking?")}</h2>
  <p class="text-muted">
    {$_t("Walk through a whole visit with a practice device. You need no account and no signal.")}
  </p>
  <Button class="big" onclick={practise}>{$_t("Practice")}</Button>
</section>
