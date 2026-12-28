<script lang="ts">
  import { UsernameField } from "$components/account";
  import { Toast } from "$components/toasts";
  import { Button, Field, Message, Panel } from "$components/ui";
  import {
    _t,
    requestProblem,
    RequestError,
    t,
    UserApi,
    type ListedPerson,
    type UserModel,
  } from "$lib";
  /** Someone else's name and what they sign in with, for whoever manages them. */
  let {
    person,
    signsIn,
    onchange,
  }: {
    person: ListedPerson;
    /** Only people who can sign in hear about it by email. */
    signsIn: boolean;
    onchange: () => Promise<unknown>;
  } = $props();

  // What is typed here stays while the lists are read again.
  // svelte-ignore state_referenced_locally
  let name = $state(person.name);
  // svelte-ignore state_referenced_locally
  let email = $state(person.email);
  // svelte-ignore state_referenced_locally
  let username = $state(person.username ?? "");
  let fine = $state(true);
  let busy = $state(false);
  let problem = $state("");
  /** The address the email didn't get to. */
  let unreached = $state("");

  const changes = $derived.by(() => {
    const typed = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      username: username.trim(),
    };
    const now: Partial<UserModel> = {};
    if (typed.name !== person.name) now.name = typed.name;
    if (typed.email !== person.email.toLowerCase()) now.email = typed.email;
    if (typed.username !== (person.username ?? "")) now.username = typed.username;
    return now;
  });
  const hears = $derived(signsIn && !!(changes.email || changes.username));

  const save = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = unreached = "";
    try {
      const { told, ...saved } = await new UserApi().update(changes, {
        uid: person.uid,
      });
      ({ name, email, username } = saved);
      if (told === false) unreached = saved.email;
      else
        Toast.success(
          told
            ? t("Saved. {email} got an email about it", {
                values: { email: saved.email },
              })
            : t("Details saved"),
          4000,
        );
      await onchange().catch(() => {});
    } catch (error) {
      const { status, message } = error as RequestError;
      problem =
        message && [400, 403, 404, 409].includes(status)
          ? message
          : requestProblem(status);
    }
    busy = false;
  };
</script>

<Panel title={$_t("Details")}>
  <form class="grid gap-4" onsubmit={save}>
    {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
    {#if unreached}
      <Message
        kind="problem"
        title={$_t("Saved, but the email to {email} failed", {
          values: { email: unreached },
        })}
      >
        {$_t(
          "Look for a typing mistake. If there is none, tell them yourself: codes and links go to this address now.",
        )}
      </Message>
    {/if}
    <Field label={$_t("Name")}>
      {#snippet children(field)}
        <input
          {...field}
          name="person-name"
          class="control"
          autocomplete="off"
          maxlength="150"
          required
          bind:value={name}
        />
      {/snippet}
    </Field>
    <Field label={$_t("Email")}>
      {#snippet children(field)}
        <input
          {...field}
          name="person-email"
          type="email"
          class="control"
          autocomplete="off"
          autocapitalize="none"
          maxlength="150"
          required
          bind:value={email}
        />
      {/snippet}
    </Field>
    <UsernameField
      bind:value={username}
      own={person.username ?? ""}
      someoneElse
      bind:fine
    />
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2.5">
      <Button
        type="submit"
        {busy}
        disabled={!Object.keys(changes).length || !fine || !name.trim()}
        >{$_t("Save details")}</Button
      >
      {#if hears}
        <p class="flex-[1_1_160px] text-[13px]/5 text-muted">
          {changes.email
            ? $_t("Both the new and the old address get an email about it.")
            : $_t("They get an email with their new username.")}
        </p>
      {/if}
    </div>
  </form>
</Panel>
