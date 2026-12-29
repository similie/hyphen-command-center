<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { UsernameField } from "$components/account";
  import { Toast } from "$components/toasts";
  import { Button, Field, Message, Panel, Switch } from "$components/ui";
  import {
    _t,
    requestProblem,
    RequestError,
    t,
    UserApi,
    UserRoles,
    type UserModel,
  } from "$lib";
  import Picture from "./Picture.svelte";
  /** Your name and how to reach you. */
  let { user }: { user: UserModel } = $props();

  // What is typed here stays while the page reads the person again.
  // svelte-ignore state_referenced_locally
  let name = $state(user.name);
  // svelte-ignore state_referenced_locally
  let username = $state(user.username);
  // svelte-ignore state_referenced_locally
  let email = $state(user.email);
  // svelte-ignore state_referenced_locally
  let avatar = $state(user.avatar || undefined);
  // svelte-ignore state_referenced_locally
  let quiet = $state(!!user.optOut);
  let fine = $state(true);
  let busy = $state(false);
  let problem = $state("");

  /** Sign-in codes go there, so others ask someone who manages users. */
  const mayChangeEmail = $derived(user.role >= UserRoles.USER_MANAGER);
  const changed = $derived(
    name.trim() !== user.name ||
      username.trim() !== user.username ||
      email.trim() !== user.email ||
      (avatar ?? "") !== (user.avatar ?? "") ||
      quiet !== !!user.optOut,
  );

  const save = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
      const saved = await new UserApi().profile(user.uid, {
        name: name.trim(),
        username: username.trim(),
        avatar: (avatar ?? null) as UserModel["avatar"],
        optOut: quiet,
        ...(mayChangeEmail && { email: email.trim() }),
      });
      ({ name, username, email } = saved);
      // The menu and every other page show it too.
      await invalidateAll();
      Toast.success(t("Profile saved"), 4000);
    } catch (error) {
      const { status, message } = error as RequestError;
      problem = message && [400, 409].includes(status) ? message : requestProblem(status);
    }
    busy = false;
  };
</script>

<Panel title={$_t("Profile")}>
  <form class="grid gap-5" onsubmit={save}>
    {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
    <Picture title={$_t("Your picture")} bind:avatar disabled={busy} />
    <div class="grid gap-5 min-[560px]:grid-cols-2">
      <Field label={$_t("Name")}>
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
      <UsernameField bind:value={username} own={user.username} bind:fine />
    </div>
    {#if mayChangeEmail}
      <Field
        label={$_t("Email")}
        hint={$_t("Sign-in codes and reset links go here.")}
      >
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
          />
        {/snippet}
      </Field>
    {:else}
      <div>
        <p class="text-[13px]/[18px] text-muted">{$_t("Email")}</p>
        <p class="mt-1 font-medium [overflow-wrap:anywhere]">{user.email}</p>
        <p class="text-[13px]/5 text-muted">
          {$_t("Sign-in codes and reset links go here.")}
        </p>
      </div>
    {/if}
    <Switch
      label={$_t("Only email me about signing in")}
      hint={$_t("Then you get no emails about device problems.")}
      bind:checked={quiet}
    />
    <Button
      kind="main"
      type="submit"
      {busy}
      disabled={!changed || !fine || !name.trim()}
      class="justify-self-start">{$_t("Save profile")}</Button
    >
  </form>
</Panel>
