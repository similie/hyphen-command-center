<script lang="ts" module>
  export type Fact = { label: string; value: string };
</script>

<script lang="ts">
  /** Names and values, two next to each other. */
  let { facts }: { facts: Fact[] } = $props();
</script>

<dl class="grid grid-cols-2 gap-4">
  {#each facts as { label, value } (label)}
    <div class="min-w-0">
      <dt class="text-[13px]/5 text-muted">{label}</dt>
      <dd class="font-medium break-words">{value}</dd>
    </div>
  {/each}
</dl>
