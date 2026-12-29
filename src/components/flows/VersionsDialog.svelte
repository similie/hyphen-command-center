<script lang="ts">
  import Loaded from "$components/fleet/Loaded.svelte";
  import { Button, Dialog } from "$components/ui";
  import { _t, clock, FlowVersionModel } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** What ran before. Published drawings never change. */
  let { onclose }: { onclose: () => void } = $props();
  const studio = useStudio();
  let open = $state(true);
  const MOST = 50;
  const load = () =>
    new FlowVersionModel()
      .find({ flow: studio.flow.id as any })
      .sort({ number: "DESC" })
      .limit(MOST)
      .fetch();
</script>

<Dialog bind:open title={$_t("Versions")} {onclose}>
  <Loaded {load} live={false}>
    {#snippet children(versions)}
      <ul class="divide-y divide-hairline">
        {#each versions as version (version.id)}
          {@const when = ago(version.createdAt!, $clock, $locale ?? undefined)}
          <li class="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
            <div class="min-w-0">
              <p class="text-sm font-medium">
                {$_t("Version {number}", { values: { number: version.number } })}
                {#if version.id === studio.flow.version}
                  <span class="font-normal text-muted"
                    >· {studio.flow.enabled ? $_t("runs now") : $_t("runs when the flow is on")}</span
                  >
                {/if}
              </p>
              <p class="text-[13px]/5 break-words text-muted">
                {version.publishedBy
                  ? $_t("{when}, by {name}", {
                      values: { when, name: version.publishedBy },
                    })
                  : when}
              </p>
            </div>
            <Button
              onclick={() => {
                studio.view(version);
                open = false;
                onclose();
              }}
              >{$_t("Look at it")}<span class="sr-only"
                >&nbsp;{$_t("Version {number}", { values: { number: version.number } })}</span
              ></Button
            >
          </li>
        {:else}
          <li class="text-muted">{$_t("Nothing is published yet.")}</li>
        {/each}
      </ul>
    {/snippet}
  </Loaded>
</Dialog>
