<script lang="ts">
  import { Button, Panel } from "$components/ui";
  import { _t, siteUser, UserRoles } from "$lib";
  import { valuesIn, withoutMeaning } from "$lib/highlights";
  import { openDevice } from "$lib/open-device.svelte";
  /** Numbers it sends that nobody explained yet. */
  const open = openDevice();
  const content = $derived(open.latest?.message?.content);
  const values = $derived(valuesIn(content));
  const names = $derived(withoutMeaning(content, open.readings));
  const explains = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.USER_MANAGER,
  );
</script>

{#if content}
  <Panel title={$_t("Arriving without a meaning")} flush>
    {#if names.length}
      <ul class="divide-y divide-hairline">
        {#each names as name (name)}
          <li class="flex items-center justify-between gap-3 px-3.5 py-2">
            <div class="min-w-0 text-sm">
              <code class="break-words">{name}</code>
              <span class="ml-2 text-muted">{String(values.get(name))}</span>
            </div>
            {#if explains && open.device.profile}
              <Button
                kind="text"
                href="/highlights/new?{new URLSearchParams({
                  profile: String(open.device.profile),
                  key: name,
                })}"
                >{$_t("Highlight it")}<span class="sr-only">&nbsp;{name}</span
                ></Button
              >
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="px-3.5 py-4 text-muted">
        {$_t("Everything in the last message has a meaning.")}
      </p>
    {/if}
  </Panel>
{/if}
