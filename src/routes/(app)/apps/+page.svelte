<script lang="ts">
  import { DestroyModelModal, Toast } from "$components";
  import AppForm from "$components/apps/AppForm.svelte";
  import RecordList from "$components/fleet/RecordList.svelte";
  import { Button, Status } from "$components/ui";
  import {
    _t,
    AppApi,
    clock,
    requestProblem,
    RequestError,
    SiteModel,
    t,
    UserRoles,
    type ISite,
    type ListedApp,
  } from "$lib";
  import { APP_RIGHTS } from "$lib/apps";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** Programs that work with the fleet by themselves, through the SDK. */
  let filling = $state(false);
  let renews = $state(false);
  let asking = $state(false);
  let stopping = $state(false);
  /** The one that a dialog is about. */
  let chosen = $state.raw<ListedApp>();
  let running = $state(false);

  const load = async () => {
    const [apps, sites] = await Promise.all([new AppApi().all(), new SiteModel().all()]);
    running = apps.some(({ paused }) => !paused);
    return { records: apps.map((app) => ({ ...app, id: app.uid })), sites };
  };
  const fill = (app?: ListedApp, key = false) =>
    ([chosen, renews, filling] = [app, key, true]);
  const day = (at: string) =>
    new Date(at).toLocaleDateString($locale ?? undefined, { dateStyle: "medium" });
  const ranOut = ({ expiresAt }: ListedApp) =>
    !!expiresAt && Date.parse(expiresAt) <= $clock;
  const placesOf = ({ sites: some }: ListedApp, sites: ISite[]) => {
    if (!some) return $_t("The whole fleet");
    const names = some.map(
      (id) =>
        sites.find((site) => site.id === id)?.name ?? $_t("a site that was deleted"),
    );
    return new Intl.ListFormat($locale ?? undefined).format(names);
  };
  const about = (app: ListedApp) =>
    [
      app.lastUsedAt
        ? $_t("Used {ago}", {
            values: { ago: ago(app.lastUsedAt, $clock, $locale ?? undefined) },
          })
        : $_t("Not used yet"),
      $_t("Key ends with {ending}", { values: { ending: app.ending } }),
      ranOut(app)
        ? ""
        : app.expiresAt
          ? $_t("Works until {day}", { values: { day: day(app.expiresAt) } })
          : $_t("Works until somebody ends it"),
      app.madeBy
        ? $_t("Made by {name}", { values: { name: app.madeBy.name } })
        : $_t("Made by somebody who left"),
    ]
      .filter(Boolean)
      .join(" · ");

  /** Does it, says so, and shows the list as it is now. */
  const act = async (work: Promise<unknown>, done: string, again: () => Promise<void>) => {
    try {
      await work;
      Toast.success(done, 4000);
    } catch (error) {
      const { status, message } = error as RequestError;
      Toast.error(t(status === 404 ? message : requestProblem(status)));
    }
    await again();
  };
</script>

<RecordList
  title={$_t("Apps")}
  lead={$_t(
    "An app is a program of your own that works with your fleet, such as one that keeps the readings in its own database. It comes in with a key, through the SDK.",
  )}
  create={{ label: $_t("Add an app"), onclick: () => fill() }}
  role={UserRoles.ADMIN}
  {load}
  empty={{
    title: $_t("No apps yet"),
    text: $_t("Add one, and put its key in the program."),
  }}
>
  {#snippet actions()}
    {#if running}
      <Button kind="destructive" onclick={() => (stopping = true)}
        >{$_t("Pause all apps")}</Button
      >
    {/if}
  {/snippet}
  {#snippet row(app, { sites }, again)}
    <li class="item">
      <div class="min-w-0">
        <h2>{app.name}</h2>
        <p class="text-[13px]/5 text-muted">
          {$_t(APP_RIGHTS.find(({ value }) => value === app.may)?.short ?? "")} ·
          {placesOf(app, sites)}
        </p>
        <p class="mt-1 text-[13px]/5 text-muted">{about(app)}</p>
        {#if app.paused}
          <p class="mt-1.5 text-[13px]/5">
            <Status kind="attention" wrap
              >{$_t("Paused. It gets no answer until you let it in again.")}</Status
            >
          </p>
        {/if}
        {#if ranOut(app)}
          <p class="mt-1.5 text-[13px]/5">
            <Status kind="attention" wrap
              >{$_t("The time of its key ran out on {day}. Give it another one.", {
                values: { day: day(app.expiresAt!) },
              })}</Status
            >
          </p>
        {/if}
      </div>
      <div class="flex flex-wrap gap-2.5">
        <Button onclick={() => fill(app)}
          >{$_t("Change")}<span class="sr-only">&nbsp;{app.name}</span></Button
        >
        <Button onclick={() => fill(app, true)}
          >{$_t("Another key")}<span class="sr-only">&nbsp;{app.name}</span></Button
        >
        <Button
          onclick={() =>
            act(
              new AppApi().pause(app.uid, !app.paused),
              app.paused
                ? t("It can come in again")
                : t("Paused. What still waited for a device is canceled"),
              again,
            )}
          >{app.paused ? $_t("Let it in again") : $_t("Pause")}<span class="sr-only"
            >&nbsp;{app.name}</span
          ></Button
        >
        <Button onclick={() => ([chosen, asking] = [app, true])}
          >{$_t("End")}<span class="sr-only">&nbsp;{app.name}</span></Button
        >
      </div>
    </li>
  {/snippet}
  {#snippet below({ sites }, again)}
    <AppForm bind:open={filling} app={chosen} {renews} {sites} ondone={again} />
    <DestroyModelModal
      bind:open={stopping}
      title={$_t("Pause all apps?")}
      body={$_t(
        "None gets an answer any more, and what still waits for a device is canceled. You let each of them in again here.",
      )}
      btnText="Pause all"
      onDestroy={() => act(new AppApi().pauseAll(), t("All apps are paused"), again)}
    />
    <DestroyModelModal
      bind:open={asking}
      title={$_t("End {name}?", { values: { name: chosen?.name ?? "" } })}
      body={$_t(
        "Its key stops at once, wherever the program runs, and what still waits for a device is canceled. To only stop it for a while, pause it.",
      )}
      btnText="End"
      onDestroy={() =>
        act(new AppApi().end(chosen!.uid), t("Ended. It can't come in any more"), again)}
    />
  {/snippet}
</RecordList>
