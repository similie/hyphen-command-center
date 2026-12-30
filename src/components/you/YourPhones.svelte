<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Message, Panel } from "$components/ui";
  import {
    _t,
    clock,
    requestProblem,
    RequestError,
    t,
    UserApi,
    type SignedInPhone,
  } from "$lib";
  import { ago } from "$lib/time-zones";
  import { onMount } from "svelte";
  /** Phones that stay signed in to the app. Without any there is nothing to see. */
  let phones = $state.raw<SignedInPhone[]>([]);
  let asking = $state("");
  let busy = $state(false);
  let problem = $state("");
  const api = new UserApi();

  const load = async () => {
    try {
      phones = await api.phones();
      problem = "";
    } catch (error) {
      problem = requestProblem((error as RequestError).status);
    }
  };
  onMount(load);

  const end = async ({ uid, name }: SignedInPhone) => {
    if (busy) return;
    busy = true;
    try {
      await api.endPhone(uid);
      Toast.success(t("{name} is signed out", { values: { name } }));
    } catch (error) {
      const { status } = error as RequestError;
      // Somebody ended it already, maybe on the phone.
      if (status !== 404) Toast.error(requestProblem(status));
    }
    asking = "";
    await load();
    busy = false;
  };
</script>

{#if phones.length || problem}
  <Panel title={$_t("Your phones")}>
    {#if problem}
      <Message kind="problem" title={$_t(problem)}>
        {#snippet actions()}<Button onclick={load}>{$_t("Try again")}</Button>{/snippet}
      </Message>
    {/if}
    <p class="text-[13px]/5 text-muted">
      {$_t("They stay signed in to Hyphen Field until 30 days after their last contact.")}
    </p>
    <ul class="divide-y divide-hairline">
      {#each phones as phone (phone.uid)}
        <li class="grid gap-3 py-3.5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="truncate font-medium">{phone.name}</p>
              <p class="text-[13px]/5 text-muted">
                {$_t("Used {when}", { values: { when: ago(phone.lastUsedAt, $clock) } })}
              </p>
            </div>
            {#if asking !== phone.uid}
              <Button disabled={busy} onclick={() => (asking = phone.uid)}
                >{$_t("Sign out")}</Button
              >
            {/if}
          </div>
          {#if asking === phone.uid}
            <p>
              {$_t(
                "This phone needs your password again. So do your other browsers, but not this one.",
              )}
            </p>
            <div class="flex flex-wrap gap-2.5">
              <Button disabled={busy} onclick={() => (asking = "")}>{$_t("Keep it")}</Button>
              <Button kind="destructive" {busy} onclick={() => end(phone)}
                >{$_t("Sign out this phone")}</Button
              >
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  </Panel>
{/if}
