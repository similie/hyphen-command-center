<script lang="ts">
  import { Button, Choices, Field } from "$components/ui";
  import { _t, t, type FlowDocument } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import type { PlaceKind } from "$lib/flows/words";
  import NameField from "./NameField.svelte";
  import Remove from "./Remove.svelte";
  import { START } from "$lib/flows/drawing";
  /** From which devices messages come in, and which ones. */
  const studio = useStudio();
  const start = $derived(studio.shown.start);
  type Kind = FlowDocument["start"]["from"]["kind"];
  const KINDS: Record<Kind, string> = {
    everything: "All devices",
    site: "The devices of a site",
    profile: "The devices of a profile",
    sensor: "The devices with a sensor",
    device: "One device",
  };
  const WHICH: Record<PlaceKind, string> = {
    site: "Site",
    profile: "Profile",
    sensor: "Sensor",
    device: "Device",
  };
  const { kind, id } = $derived(start.from);
  const [newest] = $derived(studio.samples);
  /** The topics devices really use, for every device: Hy/Post/Air/+ */
  const topics = $derived(
    [
      ...new Set(
        studio.heard.map(({ topic, identity }) =>
          topic
            .split("/")
            .map((part) => (part === identity ? "+" : part))
            .join("/"),
        ),
      ),
    ].filter((topic) => !start.topics.includes(topic)),
  );
  const set = (topics: string[], what = "") => studio.start({ topics }, what);
</script>

<Field label={$_t("From")}>
  {#snippet children(attributes)}
    <select
      {...attributes}
      class="control"
      disabled={!studio.editable}
      value={kind}
      onchange={(event) =>
        studio.start({ from: { kind: event.currentTarget.value as Kind } })}
    >
      {#each Object.entries(KINDS) as [one, words] (one)}
        <option value={one}>{$_t(words)}</option>
      {/each}
    </select>
  {/snippet}
</Field>
{#if kind !== "everything"}
  {@const places = studio.around.places[kind]}
  <Field
    label={$_t(WHICH[kind])}
    hint={places.length ? "" : $_t("There is none yet.")}
  >
    {#snippet children(attributes)}
      <select
        {...attributes}
        class="control"
        disabled={!studio.editable}
        value={id ?? ""}
        onchange={(event) =>
          studio.start({ from: { kind, id: event.currentTarget.value || undefined } })}
      >
        {#if !places.some((one) => one.id === id)}
          <option value={id ?? ""}
            >{id ? $_t("This one was deleted") : $_t("Choose one")}</option
          >
        {/if}
        {#each places as one (one.id)}
          <option value={one.id}>{one.name}</option>
        {/each}
      </select>
    {/snippet}
  </Field>
{/if}
<Choices
  legend={$_t("Which messages")}
  disabled={!studio.editable}
  value={start.topics.length ? "topics" : "readings"}
  choices={[
    {
      value: "readings",
      label: $_t("Every reading"),
      about: $_t("Not the health reports, and not the answers to commands."),
    },
    { value: "topics", label: $_t("Only some topics") },
  ]}
  onchange={(which) => set(which === "topics" ? [topics[0] ?? ""] : [])}
/>
{#if start.topics.length}
  <div class="grid gap-2">
    <p class="text-[13px]/5 text-muted">
      {$_t("+ stands for one part of a topic, such as the identity of a device. # stands for the rest.")}
    </p>
    {#each start.topics as topic, i (i)}
      <div class="flex items-start gap-1">
        <div class="min-w-0 flex-1">
          <NameField
            step={START}
            label={$_t("Topic")}
            placeholder="Hy/Post/Air/+"
            value={topic}
            groups={topics.length
              ? [
                  {
                    title: $_t("Topics of these devices"),
                    choices: topics.map((one) => ({ value: one, label: one, code: true })),
                  },
                ]
              : []}
            onchange={(next) => set(start.topics.with(i, next), `topic ${i}`)}
          />
        </div>
        {#if studio.editable && start.topics.length > 1}
          <Remove
            label={$_t("Remove {name}", { values: { name: topic || t("this topic") } })}
            onclick={() => set(start.topics.toSpliced(i, 1))}
          />
        {/if}
      </div>
    {/each}
    {#if studio.editable}
      <div>
        <Button onclick={() => set([...start.topics, ""])}>{$_t("Add a topic")}</Button>
      </div>
    {/if}
  </div>
{/if}
<p class="text-[13px]/5 text-muted">
  {#if newest}
    {$_t("{count, plural, one {# device sends} other {# devices send}} messages like that. The newest came from {device}.", {
      values: { count: studio.samples.length, device: newest.device },
    })}
  {:else}
    {$_t("No device has sent a message like that yet.")}
  {/if}
</p>
