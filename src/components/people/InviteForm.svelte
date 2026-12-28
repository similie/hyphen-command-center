<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Drawer, Field, Message } from "$components/ui";
  import {
    _t,
    requestProblem,
    RequestError,
    t,
    UserApi,
    UserRoles,
    type InvitationResponse,
  } from "$lib";
  import LinkToPass from "./LinkToPass.svelte";
  import RolePicker from "./RolePicker.svelte";
  /** Asks someone to join. They choose their own username and password. */
  let {
    open = $bindable(false),
    oninvited,
  }: { open?: boolean; oninvited: (uid: string) => Promise<unknown> } = $props();
  const id = $props.id();

  let name = $state("");
  let email = $state("");
  let role = $state(UserRoles.USER);
  let busy = $state(false);
  let problem = $state("");
  let unsent = $state<InvitationResponse>();

  $effect(() => {
    if (open) return;
    [name, email, role, problem, unsent] = ["", "", UserRoles.USER, "", undefined];
  });

  const send = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
      const invitation = await new UserApi().invite({ name, email, role });
      await oninvited(invitation.uid);
      if (invitation.sent) {
        Toast.success(t("Invitation sent"), 4000);
        open = false;
      } else unsent = invitation;
    } catch (error) {
      const { status, message } = error as RequestError;
      problem = [400, 403, 409].includes(status)
        ? message
        : requestProblem(status);
    }
    busy = false;
  };
</script>

<Drawer bind:open title={$_t("Invite someone")}>
  {#if unsent}
    <div class="grid gap-4">
      <p>
        {$_t("{name} is on the list of invited people.", { values: { name } })}
      </p>
      <LinkToPass link={unsent.link} />
    </div>
  {:else}
    <form {id} class="grid gap-5" onsubmit={send}>
      {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
      <Field label={$_t("Name")}>
        {#snippet children(field)}
          <input
            {...field}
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
            type="email"
            class="control"
            autocomplete="off"
            maxlength="150"
            required
            bind:value={email}
          />
        {/snippet}
      </Field>
      <RolePicker bind:value={role} />
      <p class="text-[13px]/5 text-muted">
        {$_t(
          "They get a link that works for 7 days, and choose their own username and password.",
        )}
      </p>
    </form>
  {/if}
  {#snippet footer()}
    {#if unsent}
      <Button onclick={() => (open = false)}>{$_t("Done")}</Button>
    {:else}
      <Button onclick={() => (open = false)}>{$_t("Cancel")}</Button>
      <Button kind="main" type="submit" form={id} {busy}
        >{$_t("Send invitation")}</Button
      >
    {/if}
  {/snippet}
</Drawer>
