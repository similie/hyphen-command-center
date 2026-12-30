<script lang="ts">
  import type { IDeviceConfig } from "$lib";
  import { openDevice } from "$lib/open-device.svelte";
  import CommandStage from "./CommandStage.svelte";
  /** How far a command of the open device got. */
  let { command, when = false }: { command: IDeviceConfig; when?: boolean } = $props();
  const open = openDevice();
</script>

<CommandStage
  {command}
  {when}
  input={open.descriptionOf(command.actionType, command.actionName)?.input}
/>
