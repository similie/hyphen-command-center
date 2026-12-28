<script lang="ts">
  import { Button, Field, Message } from "$components/ui";
  import {
    _t,
    formatMessageServerMessage,
    requestProblem,
    RequestError,
    suggestUsername,
    UserApi,
  } from "$lib";
  import PasswordField from "./PasswordField.svelte";
  import UsernameField from "./UsernameField.svelte";
  /** The last step for a new person: their name, username and password. */
  let {
    person,
    proof,
    onwaiting,
    onended,
  }: {
    person: { name: string; email: string };
    /** The registration of who signs up, or the secret of an invitation. */
    proof: { uid?: string; token?: string };
    /** The account is made, but someone has to let them in. */
    onwaiting?: () => void;
    /** The link was used, or doesn't work any more. */
    onended: () => void;
  } = $props();

  const api = new UserApi();
  // svelte-ignore state_referenced_locally
  let name = $state(person.name);
  // svelte-ignore state_referenced_locally
  let username = $state(suggestUsername(person.email));
  let password = $state("");
  let busy = $state(false);
  let problem = $state("");

  const create = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
      const answer = await api.accountCreate({
        ...proof,
        name,
        username,
        password,
      });
      if (!answer?.pending) {
        // A full load, so every part of the page starts with the new session.
        location.href = "/";
        return;
      }
      onwaiting?.();
    } catch (error) {
      const { status, message } = error as RequestError;
      if (status === 401) onended();
      else if (status === 400) problem = formatMessageServerMessage(message);
      else problem = requestProblem(status);
    }
    busy = false;
  };
</script>

{#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
<form class="grid gap-4" onsubmit={create}>
  <Field label={$_t("Full name")}>
    {#snippet children(field)}
      <input
        {...field}
        name="name"
        class="control"
        autocomplete="name"
        maxlength="150"
        required
        bind:value={name}
      />
    {/snippet}
  </Field>
  <UsernameField bind:value={username} token={proof.token ?? proof.uid} />
  <PasswordField label={$_t("Password")} fresh bind:value={password} />
  <Button kind="main" type="submit" {busy} class="w-full"
    >{$_t("Create account")}</Button
  >
</form>
