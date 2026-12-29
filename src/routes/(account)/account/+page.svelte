<script lang="ts">
  import { page } from "$app/state";
  import { Step } from "$components/account";
  import { MarkdownContentRender } from "$components/content/markdown";
  import { Button, Dialog, Field, Message } from "$components/ui";
  import {
    _t,
    formatMessageServerMessage,
    requestProblem,
    UserApi,
  } from "$lib";

  const api = new UserApi();
  const licence = $derived(page.data.licenseAgreement);
  let name = $state("");
  let email = $state("");
  let accepted = $state(false);
  let reading = $state(false);
  let busy = $state(false);
  let sentTo = $state("");
  let sentAt = 0;
  let problem = $state("");
  let note = $state("");

  const HOUR = 60 * 60_000;
  const PROBLEMS: Record<string, string> = {
    "Too many tries. Wait an hour": requestProblem(429),
    "Failed to send validation email":
      "The email could not be sent. Check the address, or try again later.",
  };

  const send = async () => {
    if (busy) return;
    problem = note = "";
    if (sentTo && Date.now() - sentAt < HOUR) {
      problem =
        "We sent a link there less than an hour ago. Look in spam, or try again later.";
      return;
    }
    busy = true;
    try {
      const { ok, message } = await api.startAccount({ name, email });
      if (ok) {
        if (sentTo) note = "Sent again.";
        sentTo = email;
        sentAt = Date.now();
      } else {
        problem =
          PROBLEMS[formatMessageServerMessage(message ?? "")] ??
          requestProblem(500);
      }
    } catch {
      problem = requestProblem();
    }
    busy = false;
  };
</script>

{#if !page.data.config?.publicSite}
  <Step title={$_t("Ask for an invitation")}>
    {#snippet lead()}{$_t(
        "People can't sign up here by themselves. Someone who manages users can invite you by email.",
      )}{/snippet}
    <Button href="/signin" class="justify-self-start"
      >{$_t("Back to sign in")}</Button
    >
  </Step>
{:else if sentTo}
  <Step title={$_t("Check your email")}>
    {#snippet lead()}{$_t(
        "We sent a link to {address}. Open it on this device to finish your account.",
        { values: { address: sentTo } },
      )}{/snippet}
    {#if problem}
      <Message kind="warning" title={$_t(problem)} />
    {:else if note}
      <Message title={$_t(note)} />
    {:else}
      <p class="text-[13px]/5 text-muted">
        {$_t(
          "Nothing there after a few minutes? Look in spam, or send it again.",
        )}
      </p>
    {/if}
    <div class="flex flex-wrap gap-2.5">
      <Button {busy} onclick={send}>{$_t("Send it again")}</Button>
      <Button
        onclick={() => {
          sentTo = problem = note = "";
        }}>{$_t("Use another email")}</Button
      >
    </div>
  </Step>
{:else}
  <Step title={$_t("Create an account")}>
    {#snippet lead()}{$_t(
        "We'll email you a link to finish setting it up.",
      )}{/snippet}
    {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
    <form
      class="grid gap-4"
      onsubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <Field label={$_t("Your name")}>
        {#snippet children(field)}
          <input
            {...field}
            name="name"
            class="control"
            autocomplete="name"
            maxlength="100"
            required
            bind:value={name}
          />
        {/snippet}
      </Field>
      <Field label={$_t("Email")}>
        {#snippet children(field)}
          <input
            {...field}
            name="email"
            type="email"
            class="control"
            autocomplete="email"
            required
            bind:value={email}
          />
        {/snippet}
      </Field>
      {#if licence}
        <div class="flex items-start gap-3">
          <input
            id="licence"
            type="checkbox"
            class="mt-0.5 size-5 flex-none rounded-sm border-border-strong bg-surface text-on"
            required
            bind:checked={accepted}
          />
          <div>
            <label for="licence">{$_t("I accept the licence agreement")}</label>
            <Button
              kind="text"
              class="ml-1.5 min-h-6!"
              onclick={() => (reading = true)}>{$_t("Read it")}</Button
            >
          </div>
        </div>
      {/if}
      <Button kind="main" type="submit" {busy} class="w-full"
        >{$_t("Send the link")}</Button
      >
    </form>
    <p class="text-[13px]/5">
      {$_t("Already have an account?")}
      <Button kind="text" href="/signin" class="ml-1">{$_t("Sign in")}</Button>
    </p>
  </Step>
{/if}

{#if licence}
  <Dialog bind:open={reading} wide title={$_t("Licence agreement")}>
    <MarkdownContentRender content={licence.content} />
    {#snippet footer()}
      <Button
        kind="main"
        onclick={() => {
          accepted = true;
          reading = false;
        }}>{$_t("I accept")}</Button
      >
    {/snippet}
  </Dialog>
{/if}
