<script lang="ts">
  import { Button, Field, Message } from "../ui";
  import { _t } from "$lib/i18n";
  import type { Words } from "$lib/field/check";
  import type { Account } from "../account.svelte";
  import type { FieldVisit } from "../visit.svelte";
  import Row from "../Row.svelte";
  /** What was checked and changed, and a note for whoever comes next. */
  let { account, visit }: { account: Account; visit: FieldVisit } = $props();
  let busy = $state(false);
  const open = $derived(visit.open);
  const site = $derived(
    visit.kit?.bag.sites.find(({ id }) => id === visit.device?.device.site),
  );
  const started = $derived(
    open &&
      new Intl.DateTimeFormat(undefined, {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: site?.timezone,
      }).format(open.startedAt),
  );
  const checked = $derived(visit.checked ?? account.draft?.end?.checked);
  const verdict: Words = $derived(
    !checked
      ? { id: "The device said nothing yet" }
      : checked.ready
        ? { id: "Everything checks out" }
        : {
            id: "Still to do: {what}",
            values: {
              what: checked.rows
                .filter(({ state }) => state === "bad")
                .map(({ title }) => $_t(title.id, { values: title.values }))
                .join(", "),
            },
          },
  );
  const changes = $derived(
    (open?.changes ?? []).map((one) => {
      if (one.kind === "offset") {
        return {
            title: { id: "{name}", values: { name: one.label } },
            text: {
              id: "Set to {value}",
              values: { value: [one.read ?? one.to, one.unit].filter((part) => part !== undefined).join(" ") },
            },
            state: "good" as const,
        };
      }
      const { what, value } = visit.sayCall(one);
      const silent = one.answer === null;
      return {
        title: { id: "{name}", values: { name: what } },
        text: silent
          ? { id: "No answer came back" }
          : { id: "{value}", values: { value: value || $_t("Done") } },
        state: silent ? ("note" as const) : ("good" as const),
      };
    }),
  );
  const finish = async () => {
    busy = true;
    await visit.finish();
  };
</script>

<p>
  <Button
    kind="text"
    class="big"
    onclick={() => (visit.link ? visit.show("check") : (visit.screen = visit.latest ? "lost" : "find"))}
    >{$_t("Back")}</Button
  >
</p>
<h1 tabindex="-1" class="outline-none!">
  {$_t("Visit to {name}", { values: { name: open?.name ?? "" } })}
</h1>
<p class="text-muted">{started}</p>
<ul class="grid gap-3.5">
  <Row
    row={{
      title: { id: "Checked" },
      text: verdict,
      state: checked?.ready ? "good" : "note",
    }}
  />
  {#each changes as row, i (i)}
    <Row {row} />
  {:else}
    <Row row={{ title: { id: "Changed" }, text: { id: "Nothing" }, state: "good" }} />
  {/each}
</ul>
<Field label={$_t("Note for the next person")}>
  {#snippet children(attributes)}
    <textarea
      {...attributes}
      class="control"
      rows="3"
      maxlength="2000"
      placeholder={$_t("For example: cleared branches under the sensor")}
      bind:value={visit.note}
      onchange={() => visit.save()}
    ></textarea>
  {/snippet}
</Field>
<p class="rounded-[10px] bg-tint px-3.5 py-3 text-[15px]/[22px]">
  {visit.practicing
    ? $_t("This is practice. The visit isn't kept or sent.")
    : $_t("Kept on this phone. It goes to Command Center when you have a signal.")}
</p>
<Button kind="main" class="big" {busy} onclick={finish}
  >{visit.link ? $_t("Save and disconnect") : $_t("Save")}</Button
>
