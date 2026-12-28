<script lang="ts">
  import { _t, type UUID } from "$lib";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
  let {
    value = $bindable(),
    required = false,
    disabled = false,
  }: { value?: UUID; required?: boolean; disabled?: boolean } = $props();
</script>

<select class="control" {required} {disabled} bind:value>
  <option value={undefined} disabled>{$_t("Choose a profile")}</option>
  {#each $DeviceProfileStore as { id, name } (id)}
    <option value={id}>{name}</option>
  {/each}
</select>
