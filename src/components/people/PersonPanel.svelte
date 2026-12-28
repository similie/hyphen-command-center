<script lang="ts">
  import { page } from "$app/state";
  import { DestroyModelModal } from "$components";
  import { Toast } from "$components/toasts";
  import { Button, Panel } from "$components/ui";
  import {
    _t,
    clock,
    requestProblem,
    RequestError,
    t,
    UserApi,
    UserRoles,
    type PasswordLinkResponse,
  } from "$lib";
  import type { FoundPerson } from "$lib/open-people.svelte";
  import { linkLasts } from "$lib/people";
  import { ROLE_NAMES } from "$lib/roles";
  import type { Snippet } from "svelte";
  import LinkToPass from "./LinkToPass.svelte";
  import PersonDetails from "./PersonDetails.svelte";
  import RolePicker from "./RolePicker.svelte";
  /** One person and what can be done about them. The server decides if it may. */
  let {
    found,
    onchange,
  }: {
    found: FoundPerson;
    /** Somebody changed, so the lists are not right any more. */
    onchange: () => Promise<unknown>;
  } = $props();

  const api = new UserApi();
  const list = $derived(found.list);
  const person = $derived(found.person);
  const uid = $derived(person.uid);
  const name = $derived(person.name);
  const editor = $derived(page.data.session?.user);
  const me = $derived(uid === editor?.uid);
  const forAdmins = $derived(
    person.role >= UserRoles.ADMIN && (editor?.role ?? 0) < UserRoles.ADMIN,
  );

  // svelte-ignore state_referenced_locally
  let role = $state(
    list === "waiting" ? UserRoles.USER : (person.role as UserRoles),
  );
  let busy = $state(false);
  let unsent = $state<PasswordLinkResponse>();

  /** `what` says what to tell, or nothing when the panel shows it. */
  const act = async (what: () => Promise<string | void>) => {
    if (busy) return;
    busy = true;
    unsent = undefined;
    try {
      const said = await what();
      if (said) Toast.success(said, 4000);
    } catch (error) {
      const { status, message } = error as RequestError;
      console.error("Error changing a person:", error);
      Toast.error(
        message && [400, 403, 404, 409].includes(status)
          ? t(message)
          : t(requestProblem(status)),
      );
    }
    // Also after a refusal: someone else may have been first.
    await onchange().catch(() => {});
    busy = false;
  };
  const passOn = (answer: PasswordLinkResponse, said: string) => {
    if (answer.sent) return said;
    unsent = answer;
  };

  const letIn = () =>
    act(async () => {
      const { told } = await api.update({ role }, { uid });
      return told
        ? t("{name} can sign in now, and got an email about it", {
            values: { name },
          })
        : t("{name} can sign in now. The email failed, so tell them yourself", {
            values: { name },
          });
    });
  const saveRole = () =>
    act(async () => {
      await api.update({ role }, { uid });
      return t("Role saved");
    });
  const sendLink = () =>
    act(async () => passOn(await api.sendPasswordLink(uid), t("Reset link sent")));
  const signOut = () =>
    act(async () => {
      await api.signOutEverywhere(uid);
      return t("Signed out everywhere");
    });
  const again = () =>
    act(async () => passOn(await api.inviteAgain(uid), t("Invitation sent again")));
  const unblock = () =>
    act(async () => {
      await api.update({ role: UserRoles.USER, active: true }, { uid });
      return t("Unblocked as a visitor");
    });

  type Question = { title: string; body: string; button: string; yes: () => void };
  const QUESTIONS = $derived({
    block: {
      title: $_t("Block {name}?", { values: { name } }),
      body:
        person.role >= UserRoles.USER_MANAGER
          ? $_t(
              "They are signed out now and can't sign in again until you unblock them. Invitations they sent and nobody used stop working.",
            )
          : $_t(
              "They are signed out now and can't sign in again until you unblock them.",
            ),
      button: "Block",
      yes: () =>
        act(async () => {
          await api.update({ role: UserRoles.BLOCKED }, { uid });
          return t("Blocked");
        }),
    },
    decline: {
      title: $_t("Decline {name}?", { values: { name } }),
      body: $_t("They won't get access, and don't hear about it. They can ask again."),
      button: "Decline",
      yes: () =>
        act(async () => {
          await api.destroy({ uid });
          return t("Declined");
        }),
    },
    remove: {
      title: $_t("Delete {name}?", { values: { name } }),
      body: $_t(
        "This can't be undone. Device problems they took keep their name.",
      ),
      button: "Delete",
      yes: () =>
        act(async () => {
          await api.destroy({ uid });
          return t("Deleted");
        }),
    },
    withdraw: {
      title: $_t("Withdraw the invitation for {name}?", { values: { name } }),
      body: $_t("The link stops working."),
      button: "Withdraw",
      yes: () =>
        act(async () => {
          await api.withdraw(uid);
          return t("Invitation withdrawn");
        }),
    },
  } satisfies Record<string, Question>);
  let question = $state<keyof typeof QUESTIONS>("block");
  let asking = $state(false);
  const ask = (what: keyof typeof QUESTIONS) => {
    question = what;
    asking = true;
  };

  const title = $derived(
    me
      ? "You"
      : {
          waiting: "Asked to join",
          people: "Person",
          invited: "Invited",
          blocked: "Blocked",
        }[list],
  );
  const lasts = $derived(person.until ? linkLasts(person.until, $clock) : undefined);
</script>

{#snippet choice(heading: string, about: string, button: Snippet)}
  <div
    class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-3.5 py-3"
  >
    <div class="min-w-0 flex-[1_1_180px]">
      <h3 class="text-sm font-medium">{heading}</h3>
      <p class="text-[13px]/5 text-muted">{about}</p>
    </div>
    {@render button()}
  </div>
{/snippet}

<div class="grid gap-5">
  <Panel title={$_t(title)}>
    <h3 class="text-xl/7 font-medium [overflow-wrap:anywhere]">{name}</h3>
    <p class="mt-0.5 text-muted [overflow-wrap:anywhere]">{person.email}</p>
    {#if person.username}
      <p class="text-[13px]/5 text-muted [overflow-wrap:anywhere]">
        {$_t("Username {username}", { values: { username: person.username } })}
      </p>
    {/if}
    <div class="mt-4 grid gap-4">
      {#if me}
        <p>
          {$_t(
            "You can't change your own role or block yourself. Someone else who manages users can.",
          )}
        </p>
        <p class="text-[13px]/5 text-muted">
          {$_t(
            "Your name and password have a page of their own.",
          )} <a class="link text-ink" href="/profile">{$_t("Your account")}</a>
        </p>
      {:else if forAdmins}
        <p>
          {list === "invited"
            ? $_t("Invited as an admin. Only an admin can change that.")
            : $_t("Only an admin can change an admin.")}
        </p>
      {:else if list === "waiting"}
        <p>
          {$_t(
            "They have an account, but can't sign in yet. You decide what they can do.",
          )}
        </p>
        <RolePicker bind:value={role} disabled={busy} />
        <div class="flex flex-wrap gap-2.5">
          <Button kind="main" {busy} onclick={letIn}>{$_t("Let them in")}</Button>
          <Button kind="destructive" disabled={busy} onclick={() => ask("decline")}
            >{$_t("Decline")}</Button
          >
        </div>
      {:else if list === "invited"}
        <p>
          {$_t("Joins as {role}. They choose their own username and password.", {
            values: { role: $_t(ROLE_NAMES[person.role]).toLowerCase() },
          })}
        </p>
        <p class="text-[13px]/5 text-muted">
          {#if lasts}{$_t(lasts.text, { values: lasts.values })}.{/if}
          {#if person.invitedBy}{$_t("Invited by {name}.", {
              values: { name: person.invitedBy },
            })}{/if}
        </p>
        {#if unsent}<LinkToPass link={unsent.link} />{/if}
        <div class="flex flex-wrap gap-2.5">
          <Button {busy} onclick={again}>{$_t("Send again")}</Button>
          <Button kind="destructive" disabled={busy} onclick={() => ask("withdraw")}
            >{$_t("Withdraw")}</Button
          >
        </div>
      {:else if list === "blocked"}
        <p>
          {$_t(
            "Their sessions have ended and they can't sign in. Their name stays on device problems they took.",
          )}
        </p>
        <div class="flex flex-wrap gap-2.5">
          <Button {busy} onclick={unblock}>{$_t("Unblock as a visitor")}</Button>
          <Button kind="destructive" disabled={busy} onclick={() => ask("remove")}
            >{$_t("Delete")}</Button
          >
        </div>
      {:else}
        <RolePicker bind:value={role} disabled={busy} />
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <Button
            kind="main"
            {busy}
            disabled={role === person.role}
            onclick={saveRole}>{$_t("Save role")}</Button
          >
          <p class="flex-[1_1_160px] text-[13px]/5 text-muted">
            {$_t("It works at once: they sign in again and have the new role.")}
          </p>
        </div>
      {/if}
    </div>
  </Panel>

  {#if list !== "invited" && !me && !forAdmins}
    <PersonDetails {person} signsIn={list === "people"} {onchange} />
  {/if}

  {#if list === "people" && !me && !forAdmins}
    <Panel title={$_t("Access")} flush>
      <div class="divide-y divide-hairline">
        {#snippet link()}
          <Button disabled={busy} onclick={sendLink}>{$_t("Send link")}</Button>
        {/snippet}
        {#snippet out()}
          <Button disabled={busy} onclick={signOut}
            >{$_t("Sign out everywhere")}</Button
          >
        {/snippet}
        {#snippet block()}
          <Button kind="destructive" disabled={busy} onclick={() => ask("block")}
            >{$_t("Block")}</Button
          >
        {/snippet}
        {@render choice(
          $_t("Forgotten password"),
          $_t("Emails a link. You never see or set their password."),
          link,
        )}
        {#if unsent}<div class="p-3.5"><LinkToPass link={unsent.link} /></div>{/if}
        {@render choice(
          $_t("Lost phone or laptop"),
          $_t("Ends every session at once. They can sign in again."),
          out,
        )}
        {@render choice(
          $_t("Should not have access"),
          $_t("Works straight away. You can undo it."),
          block,
        )}
      </div>
    </Panel>
  {/if}
</div>

<DestroyModelModal
  bind:open={asking}
  title={QUESTIONS[question].title}
  body={QUESTIONS[question].body}
  btnText={QUESTIONS[question].button}
  onDestroy={QUESTIONS[question].yes}
/>
