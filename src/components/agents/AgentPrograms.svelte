<script lang="ts">
  import { DestroyModelModal, Toast } from "$components";
  import { Button, Panel } from "$components/ui";
  import {
    _t,
    AgentApi,
    requestProblem,
    RequestError,
    siteUser,
    t,
    type AgentProgram,
  } from "$lib";
  /** The client IDs that people made for programs. */
  let {
    programs,
    ondone,
  }: { programs: AgentProgram[]; ondone: () => Promise<unknown> } = $props();
  let asking = $state(false);
  let chosen = $state.raw<AgentProgram>();

  const remove = async () => {
    try {
      await new AgentApi().removeProgram(chosen!.uid);
      Toast.success(t("Removed. That program can't come in any more"), 4000);
    } catch (error) {
      const { status, message } = error as RequestError;
      Toast.error(t(status === 404 ? message : requestProblem(status)));
    }
    await ondone().catch(() => {});
  };
</script>

<Panel title={$_t("Client IDs")}>
  <ul class="divide-y divide-hairline">
    {#each programs as program (program.uid)}
      <li
        class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 py-3 first:pt-0 last:pb-0"
      >
        <div class="min-w-0 text-[13px]/5">
          <p class="font-medium">{program.name}</p>
          <p class="font-mono break-all text-muted">{program.uid}</p>
          <p class="break-all text-muted">{program.addresses.join(", ")}</p>
          {#if program.person.uid !== $siteUser?.uid}
            <p class="text-muted">
              {$_t("Made by {name}", { values: { name: program.person.name } })}
            </p>
          {/if}
        </div>
        <Button onclick={() => ([chosen, asking] = [program, true])}
          >{$_t("Remove")}<span class="sr-only">&nbsp;{program.name}</span></Button
        >
      </li>
    {/each}
  </ul>
</Panel>
<DestroyModelModal
  bind:open={asking}
  title={$_t("Remove the client ID of {name}?", {
    values: { name: chosen?.name ?? "" },
  })}
  body={$_t("The agents that came in with it end at once, whoever let them in.")}
  btnText="Remove"
  onDestroy={remove}
/>
