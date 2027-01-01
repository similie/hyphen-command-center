<script lang="ts">
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import RecordList from "$components/fleet/RecordList.svelte";
  import { Button, Message } from "$components/ui";
  import { _t, clock, DeviceProfile, FirmwareModel, t } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { megabytes, type Firmware } from "$lib/firmware";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";

  const api = new FirmwareModel();
  const load = async () => {
    const [{ versions: records, ...rest }, profiles] = await Promise.all([
      api.all(),
      new DeviceProfile().find().sort({ name: "ASC" }).fetch(),
    ]);
    const profilesOf = (board: string) =>
      profiles.filter(({ firmware }) => firmware === board).map(({ name }) => name);
    return { records, ...rest, profilesOf };
  };

  let input = $state<HTMLInputElement>();
  let busy = $state<"looking" | "loading" | "removing">();
  let problem = $state<{ title: string; why: string }>();
  let loaded = $state.raw<Firmware>();
  let removing = $state.raw<Firmware>();
  let asking = $state(false);

  const attempt = async (
    what: NonNullable<typeof busy>,
    title: string,
    work: () => Promise<unknown>,
  ) => {
    busy = what;
    problem = loaded = undefined;
    try {
      await work();
    } catch (error) {
      console.error("Error with the finished firmware:", error);
      problem = { title, why: whyNot(error, t("Nothing was changed. Try again in a moment.")) };
    } finally {
      busy = undefined;
    }
  };
  const look = (again: () => Promise<void>) =>
    attempt("looking", t("Hyphen could not look for new versions"), async () => {
      await api.look();
      await again();
    });
  const take = (file: File | undefined, again: () => Promise<void>) =>
    file &&
    attempt("loading", t("The file was not loaded"), async () => {
      loaded = await api.load(file);
      await again();
    });
  const remove = (again: () => Promise<void>) =>
    attempt("removing", t("The version was not removed"), async () => {
      await api.drop(removing!.id);
      await again();
    });
  const when = (moment: string) => ago(moment, $clock, $locale ?? undefined);
</script>

<RecordList
  title={$_t("Finished firmware")}
  lead={$_t(
    "Built once and signed, the same file for every board of a kind. Hyphen checks the signature before it keeps a version, and the board checks it again.",
  )}
  create={{ label: $_t("Load a file"), onclick: () => input?.click() }}
  {load}
  empty={{
    title: $_t("There is no finished firmware yet"),
    text: $_t("Look for new versions, or load the file of a release. Without internet, a file is all it takes."),
  }}
>
  {#snippet above({ from, looked }, again)}
    <input
      bind:this={input}
      class="hidden"
      type="file"
      accept=".json,application/json"
      aria-label={$_t("File of a release")}
      onchange={(event) => {
        take(event.currentTarget.files?.[0], again);
        event.currentTarget.value = "";
      }}
    />
    {#if problem}
      <Message kind="problem" title={problem.title}>{problem.why}</Message>
    {:else if loaded}
      <Message
        title={$_t("{firmware} is here", {
          values: { firmware: `${loaded.software} ${loaded.version}` },
        })}
      >
        {$_t("Its signature is right. No device gets it by itself.")}
      </Message>
    {/if}
    <div class="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
      <div class="min-w-0 text-sm text-muted" role="status">
        {#if busy === "loading"}
          <p>{$_t("Checking the file")}</p>
        {:else if from}
          <p>
            {$_t("Looks once a day at")}
            <code class="break-all">{from}</code>{looked
              ? `. ${$_t("The last time was {ago}.", { values: { ago: when(looked.at) } })}`
              : "."}
          </p>
          {#if looked?.problem}
            <p class="text-offline">{$_t(looked.problem)}</p>
          {/if}
        {:else}
          <p>{$_t("This Hyphen does not look for new versions by itself. Files are loaded by hand.")}</p>
        {/if}
      </div>
      {#if from}
        <Button busy={busy === "looking"} disabled={!!busy} onclick={() => look(again)}
          >{busy === "looking" ? $_t("Looking") : $_t("Look now")}</Button
        >
      {/if}
    </div>
  {/snippet}
  {#snippet row(one, { profilesOf })}
    {@const users = profilesOf(one.board)}
    {@const name = `${one.software} ${one.version}`}
    <li class="item">
      <div class="min-w-0">
        <h2>{name}</h2>
        <p class="text-[13px]/5 text-muted">
          <code>{one.board}</code>, {megabytes(one.size, $locale ?? undefined)}
        </p>
        <p class="text-[13px]/5 text-muted">
          {one.source === "file"
            ? $_t("Loaded by {name}, {ago}", {
                values: { name: one.by ?? $_t("somebody"), ago: when(one.at) },
              })
            : $_t("Found by Hyphen, {ago}", { values: { ago: when(one.at) } })}
        </p>
        <p class="text-[13px]/5 text-muted">
          {users.length
            ? $_t("Used by {names}", { values: { names: users.join(", ") } })
            : $_t("No profile uses it")}
        </p>
        <details class="mt-1 text-[13px]/5 text-muted">
          <summary class="cursor-pointer">{$_t("Checksum")}</summary>
          <code class="break-all">{one.sha256}</code>
        </details>
      </div>
      <Button
        disabled={!!busy}
        onclick={() => {
          removing = one;
          asking = true;
        }}>{$_t("Remove")}<span class="sr-only">&nbsp;{name}</span></Button
      >
    </li>
  {/snippet}
  {#snippet below(_, again)}
    {#if removing}
      <DestroyModelModal
        bind:open={asking}
        onDestroy={() => remove(again)}
        title={$_t("Remove {name}?", {
          values: { name: `${removing.software} ${removing.version}` },
        })}
        body={$_t(
          "Devices that run it keep running. It can't be put on a device any more, until somebody loads it again.",
        )}
        btnText="Remove"
      />
    {/if}
  {/snippet}
</RecordList>
