<script lang="ts">
  import { PasswordField, Step, UsernameField } from "$components/account";
  import { Button, Field, Message } from "$components/ui";
  import {
    _t,
    requestProblem,
    RequestError,
    suggestUsername,
    UserApi,
  } from "$lib";
  /** Nobody is here yet. Whoever can read the server's log becomes the admin. */
  let code = $state("");
  let name = $state("");
  let email = $state("");
  let username = $state("");
  let password = $state("");
  let siteName = $state("Hyphen");
  let applicationURL = $state(location.origin);
  let busy = $state(false);
  let problem = $state("");

  const save = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
      await new UserApi().setUp({
        code,
        name,
        email,
        username,
        password,
        siteName,
        applicationURL,
      });
      // A full load, so every part of the page starts with the new session.
      location.href = "/";
      return;
    } catch (error) {
      const { status, message } = error as RequestError;
      problem =
        message && [400, 403, 409].includes(status) ? message : requestProblem(status);
    }
    busy = false;
    scrollTo({ top: 0, behavior: "smooth" });
  };
</script>

<Step title={$_t("Make this yours")}>
  {#snippet lead()}{$_t(
      "Nobody is here yet. You become the admin, and can invite others after this.",
    )}{/snippet}
  {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
  <form class="grid gap-4" onsubmit={save}>
    <Field
      label={$_t("Setup code")}
      hint={$_t(
        "It is in the log of the server, so only someone who runs it can do this. It changes when the server starts again.",
      )}
    >
      {#snippet children(field)}
        <input
          {...field}
          name="code"
          class="control font-mono uppercase placeholder:normal-case"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          maxlength="50"
          required
          bind:value={code}
        />
      {/snippet}
    </Field>
    <details class="-mt-2 text-[13px]/5 text-muted">
      <summary class="cursor-pointer">{$_t("Where is that log?")}</summary>
      <p class="mt-2">{$_t("With Docker, on the server:")}</p>
      <code class="mt-1 block break-all text-ink"
        >docker compose logs hyphen | grep "Setup code"</code
      >
    </details>

    <h2 class="mt-2 text-base! font-medium!">{$_t("You")}</h2>
    <Field label={$_t("Your name")}>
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
    <Field label={$_t("Email, for sign-in codes and resets")}>
      {#snippet children(field)}
        <input
          {...field}
          name="email"
          type="email"
          class="control"
          autocomplete="email"
          maxlength="150"
          required
          bind:value={email}
          onblur={() => (username ||= suggestUsername(email))}
        />
      {/snippet}
    </Field>
    <UsernameField bind:value={username} nobody />
    <PasswordField label={$_t("Password")} fresh bind:value={password} />

    <h2 class="mt-2 text-base! font-medium!">{$_t("This install")}</h2>
    <Field label={$_t("Name")} hint={$_t("At the top of every page and email.")}>
      {#snippet children(field)}
        <input
          {...field}
          name="site"
          class="control"
          autocomplete="off"
          maxlength="64"
          required
          bind:value={siteName}
        />
      {/snippet}
    </Field>
    <Field
      label={$_t("Address")}
      hint={$_t("Links in emails go here. Change it if people use another one.")}
    >
      {#snippet children(field)}
        <input
          {...field}
          name="address"
          type="url"
          class="control"
          autocomplete="off"
          maxlength="128"
          required
          bind:value={applicationURL}
        />
      {/snippet}
    </Field>
    <Button kind="main" type="submit" {busy} class="w-full"
      >{$_t("Save and continue")}</Button
    >
  </form>
</Step>
