<script lang="ts">
  import { Button, Panel } from "$components/ui";
  import { _t, DeviceConfigActionType } from "$lib";
  import { inWords } from "$lib/commands";
  import { openDevice } from "$lib/open-device.svelte";
  import CommandStatus from "./CommandStatus.svelte";
  /** What was sent to this device, by anyone and any page. Reading a variable changes nothing. */
  const open = openDevice();
  const PAGE = 10;
  let count = $state(PAGE);
  const calls = $derived(
    open.commands.filter(
      ({ actionType }) => actionType === DeviceConfigActionType.FUNCTION,
    ),
  );
</script>

<Panel title={$_t("Recent calls")} flush>
  {#if calls.length}
    <ul class="divide-y divide-hairline">
      {#each calls.slice(0, count) as command (command.id)}
        {@const input = open.descriptionOf(
          command.actionType,
          command.actionName,
        )?.input}
        <li class="grid gap-0.5 px-3.5 py-2.5">
          <p class="min-w-0 text-sm break-words">
            <code>{command.actionName}</code>
            <span class="text-muted"
              >{command.meta.secret
                ? $_t("(hidden)")
                : inWords(input, command.data).slice(0, 80)}</span
            >
          </p>
          <CommandStatus {command} when />
          {#if command.meta.agent}
            <p class="text-[13px]/5 break-words text-muted">
              {$_t("By the agent {name}", {
                values: { name: command.meta.agent.name },
              })}
            </p>
          {:else if command.meta.app}
            <p class="text-[13px]/5 break-words text-muted">
              {$_t("By the app {name}", {
                values: { name: command.meta.app.name },
              })}
            </p>
          {/if}
        </li>
      {/each}
    </ul>
    {#if calls.length > count}
      <div class="border-t border-hairline p-3.5">
        <Button onclick={() => (count += 20)}>{$_t("Show older")}</Button>
      </div>
    {/if}
  {:else}
    <p class="px-3.5 py-4 text-muted">{$_t("Nothing was called yet.")}</p>
  {/if}
</Panel>
