<script lang="ts">
  import { page } from "$app/state";
  import { Toast } from "$components";
  import Loaded from "$components/fleet/Loaded.svelte";
  import { Button, EmptyState, Panel } from "$components/ui";
  import { Page } from "$layouts";
  import {
    _t,
    HighlightModel,
    SensorModel,
    siteUser,
    t,
    UserRoles,
    type IHighlight,
  } from "$lib";
  import { currentLink } from "$lib/navigation";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
  import { sourceName } from "$lib/words";
  import { ArrowDownOutline, ArrowUpOutline } from "flowbite-svelte-icons";

  const editable = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.USER_MANAGER,
  );
  const tabs = $derived(
    currentLink(page.url.pathname)?.tabs?.map((tab) => ({
      ...tab,
      label: $_t(tab.label),
    })),
  );
  let moving = $state(false);
  let said = $state("");

  const load = async () => {
    const [highlights, sensors] = await Promise.all([
      new HighlightModel().all(),
      new SensorModel().find().fetch(),
    ]);
    return { highlights, sensors };
  };

  const move = async (
    list: IHighlight[],
    from: number,
    to: number,
    again: () => Promise<void>,
  ) => {
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    const values = { name: list[from].name, place: to + 1, total: list.length };
    moving = true;
    try {
      // One after the other, so a failure can't leave more than one half done.
      for (const [position, { id, position: now }] of next.entries())
        if (position !== now)
          await new HighlightModel().put(id as string, { position });
      said = t("{name} is number {place} of {total} now", { values });
    } catch (error) {
      console.error("Error moving a highlight:", error);
      Toast.error(t("{name} was not moved. Try again in a moment.", { values }));
    }
    await again();
    moving = false;
  };
</script>

<Page title={$_t("Highlights")} {tabs}>
  {#snippet lead()}
    {$_t(
      "A highlight says what a value means: the temperature is this parameter from that kind of device. Only what is highlighted gets a name, a unit and a chart.",
    )}
  {/snippet}
  {#snippet actions()}
    {#if editable}
      <Button kind="main" href="/highlights/new"
        >{$_t("Create a highlight")}</Button
      >
    {/if}
  {/snippet}

  <Loaded {load}>
    {#snippet children({ highlights, sensors }, again)}
      <p class="sr-only" role="status">{said}</p>
      <Panel flush>
        {#if highlights.length}
          <p
            class="border-b border-hairline px-3.5 py-3 text-[13px]/5 text-muted"
          >
            {$_t(
              "The first one in this list that a device sends is its main reading.",
            )}
          </p>
          <ol class="divide-y divide-hairline">
            {#each highlights as highlight, i (highlight.id)}
              <li class="item">
                <div class="min-w-0">
                  <h3>
                    <a href="/highlights/{highlight.id}" class="link"
                      >{highlight.name}</a
                    >
                    {#if highlight.unit}
                      <span class="text-sm font-normal text-muted"
                        >{highlight.unit}</span
                      >
                    {/if}
                  </h3>
                  {#if highlight.sources.length}
                    <ul
                      class="mt-1.5 flex flex-wrap gap-x-[18px] gap-y-1 text-sm text-muted"
                    >
                      {#each highlight.sources as source (`${source.sensor ?? source.profile} ${source.key}`)}
                        <li>
                          <code class="text-ink">{source.key}</code>
                          {$_t("from {name}", {
                            values: {
                              name:
                                sourceName(
                                  source,
                                  $DeviceProfileStore,
                                  sensors,
                                ) ?? $_t("something that was deleted"),
                            },
                          })}
                        </li>
                      {/each}
                    </ul>
                  {:else}
                    <p class="mt-1.5 text-sm text-muted">
                      {$_t("It has no source yet, so it shows nothing.")}
                    </p>
                  {/if}
                </div>
                {#if editable}
                  <div class="flex gap-2.5">
                    <Button
                      disabled={i === 0 || moving}
                      onclick={() => move(highlights, i, i - 1, again)}
                    >
                      <ArrowUpOutline class="size-4" aria-hidden="true" />
                      <span class="sr-only"
                        >{$_t("Move {name} up", {
                          values: { name: highlight.name },
                        })}</span
                      >
                    </Button>
                    <Button
                      disabled={i === highlights.length - 1 || moving}
                      onclick={() => move(highlights, i, i + 1, again)}
                    >
                      <ArrowDownOutline class="size-4" aria-hidden="true" />
                      <span class="sr-only"
                        >{$_t("Move {name} down", {
                          values: { name: highlight.name },
                        })}</span
                      >
                    </Button>
                    <Button href="/highlights/{highlight.id}"
                      >{$_t("Configure")}<span class="sr-only"
                        >&nbsp;{highlight.name}</span
                      ></Button
                    >
                  </div>
                {/if}
              </li>
            {/each}
          </ol>
        {:else}
          <EmptyState
            title={$_t("Nothing is highlighted yet")}
            text={$_t(
              "Messages are stored and forwarded as they come. Say what one of the values means, and it gets a name, a unit and a chart.",
            )}
          >
            {#snippet actions()}
              {#if editable}
                <Button kind="main" href="/highlights/new"
                  >{$_t("Create a highlight")}</Button
                >
              {/if}
            {/snippet}
          </EmptyState>
        {/if}
      </Panel>
    {/snippet}
  </Loaded>
</Page>
