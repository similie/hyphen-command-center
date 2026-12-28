<script lang="ts">
  import { page } from "$app/state";
  import HighlightEditor from "$components/fleet/HighlightEditor.svelte";
  import Loaded from "$components/fleet/Loaded.svelte";
  import { Button, EmptyState, Panel } from "$components/ui";
  import { Page } from "$layouts";
  import { _t, HighlightModel, SensorModel, type HighlightSource } from "$lib";
  import { USUAL_NO_READING, readNoReading } from "$lib/highlights";

  const id = $derived(page.params.id as string);
  /** A source to start with, when another page sent someone here to add it. */
  const extra = $derived.by((): HighlightSource | undefined => {
    const asked = page.url.searchParams;
    const [sensor, profile] = [asked.get("sensor"), asked.get("profile")];
    if (!sensor && !profile) return undefined;
    return {
      ...(sensor ? { sensor } : { profile: profile! }),
      key: asked.get("key") ?? "",
      noReading: readNoReading(USUAL_NO_READING),
    };
  });

  const load = async () => {
    const [highlight, sensors] = await Promise.all([
      id === "new"
        ? undefined
        : new HighlightModel().all().then((all) => all.find((h) => h.id === id)),
      new SensorModel().find().sort({ name: "ASC" }).fetch(),
    ]);
    return { highlight, sensors, version: Date.now() };
  };
</script>

{#key id}
  <Loaded {load} live={false}>
    {#snippet children({ highlight, sensors, version }, again)}
      {#if !highlight && id !== "new"}
        <Page
          title={$_t("There is no such highlight")}
          back={{ href: "/highlights", label: $_t("Highlights") }}
        >
          <Panel>
            <EmptyState
              title={$_t("This highlight was deleted, or the address is wrong")}
              text={$_t("What the devices sent is still stored.")}
            >
              {#snippet actions()}
                <Button href="/highlights">{$_t("All highlights")}</Button>
              {/snippet}
            </EmptyState>
          </Panel>
        </Page>
      {:else}
        {#key version}
          <HighlightEditor {highlight} {sensors} {extra} {again} />
        {/key}
      {/if}
    {/snippet}
  </Loaded>
{/key}
