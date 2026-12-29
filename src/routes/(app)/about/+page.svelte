<script lang="ts">
  import { page } from "$app/state";
  import Loaded from "$components/fleet/Loaded.svelte";
  import { Toast } from "$components/toasts";
  import { Button, Panel, Status } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import {
    _t,
    clock,
    copyToClipboard,
    DeviceModel,
    fleetCount,
    siteUser,
    t,
    UserRoles,
  } from "$lib";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** What Hyphen is made of, what this install runs, and whether it works. */
  let { data } = $props();

  const parts = $derived([
    {
      name: "Hyphen Command Center",
      about: $_t("This website and the phone app"),
      license: "GPL 3.0",
      source: "hyphen-command-center",
    },
    {
      name: "Command Center API",
      about: $_t("Registers devices, builds firmware and forwards data"),
      license: "GPL 3.0",
      source: "hyphen-command-center-api",
    },
    {
      name: "HyphenOS",
      about: $_t("Firmware for devices. Other firmware works too."),
      license: "MIT",
      source: "hyphen-os",
    },
  ]);

  /** The newest message of the fleet. Asking for it shows whether the API answers. */
  const load = async () => {
    try {
      const [newest] = await new DeviceModel()
        .find()
        .sort({ lastTouched: { direction: "DESC", nulls: "LAST" } })
        .limit(1)
        .fetch();
      const heard = newest?.lastTouched as string | Date | null | undefined;
      return { answers: true, heard };
    } catch (error) {
      console.error("The API did not answer:", error);
      return { answers: false, heard: undefined };
    }
  };
  const QUIET_AFTER = 60 * 60_000;
  const since = (then: string | Date) => ago(then, $clock, $locale ?? undefined);
  const forSupport = $derived(
    [
      `Hyphen Command Center ${data.version}`,
      $fleetCount && `${$fleetCount.online} of ${$fleetCount.total} devices online`,
      navigator.userAgent,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  const maySetForwarders = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.USER_MANAGER,
  );
</script>

{#snippet working(name: string, about: string, kind: "online" | "offline" | "attention" | "new", state: string)}
  <li class="flex items-center justify-between gap-4 px-3.5 py-3">
    <div class="min-w-0">
      <h3 class="!text-base !font-medium">{name}</h3>
      <p class="text-[13px]/5 text-muted">{about}</p>
    </div>
    <Status {kind}>{state}</Status>
  </li>
{/snippet}

<Page title={$_t("About Hyphen")}>
  {#snippet lead()}
    {$_t(
      "Hyphen Command Center looks after loggers and sensors in the field: where they are, whether they work, and the raw data they send.",
    )}
  {/snippet}
  <Columns>
    {#snippet main()}
      <Panel title={$_t("The parts")} flush>
        <ul class="divide-y divide-hairline">
          {#each parts as { name, about, license, source } (name)}
            <li class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-3">
              <div class="min-w-0">
                <h3 class="!text-base !font-medium">{name}</h3>
                <p class="text-[13px]/5 text-muted">{about}</p>
              </div>
              <p class="flex items-center gap-3 text-[13px]/5 text-muted">
                {license}
                <a
                  class="link inline-flex min-h-6 items-center text-[15px]"
                  href="https://github.com/similie/{source}"
                  target="_blank"
                  rel="noopener"
                  >{$_t("Source")}<span class="sr-only">&nbsp;{name}</span></a
                >
              </p>
            </li>
          {/each}
        </ul>
      </Panel>
      <Panel title={$_t("Made by Similie")}>
        <div class="grid max-w-[68ch] gap-3">
          <p>
            {$_t(
              "Similie builds open tools that help communities prepare for a changing climate. The company started in Timor-Leste, and its software runs anywhere.",
            )}
          </p>
          <p>
            {$_t(
              "For alerts, history and analysis of what your sensors measure, use Parabl or a system of your own. They receive data from Hyphen through a forwarder.",
            )}
            {#if maySetForwarders}
              <a class="link" href="/admin/forwarders">{$_t("Forwarders")}</a>
            {/if}
          </p>
        </div>
      </Panel>
    {/snippet}
    {#snippet side()}
      <Panel title={$_t("This install")}>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3.5">
          <div>
            <dt class="text-[13px]/5 text-muted">{$_t("Command Center")}</dt>
            <dd class="font-medium tabular-nums">{data.version}</dd>
          </div>
          <div>
            <dt class="text-[13px]/5 text-muted">{$_t("Devices")}</dt>
            <dd class="font-medium tabular-nums">{$fleetCount?.total ?? "–"}</dd>
          </div>
          <div class="col-span-2">
            <dt class="text-[13px]/5 text-muted">{$_t("Address")}</dt>
            <dd class="font-medium break-all">{page.url.origin}</dd>
          </div>
        </dl>
        <div class="mt-4">
          <Button
            onclick={() =>
              copyToClipboard(forSupport, () => Toast.success(t("Copied"), 3000))}
            >{$_t("Copy for support")}</Button
          >
        </div>
      </Panel>
      <Panel title={$_t("Working right now")} flush>
        <Loaded {load}>
          {#snippet children({ answers, heard })}
            <ul class="divide-y divide-hairline">
              {@render working($_t("Database"), $_t("It answers"), "online", $_t("Working"))}
              {#if answers}
                {@render working($_t("Command Center API"), $_t("It answers"), "online", $_t("Working"))}
              {:else}
                {@render working($_t("Command Center API"), $_t("It doesn't answer. Devices keep what they measure."), "offline", $_t("Not working"))}
              {/if}
              {#if !answers}
                {@render working($_t("Messages from devices"), $_t("Only the API knows"), "new", $_t("Not known"))}
              {:else if !heard}
                {@render working($_t("Messages from devices"), $_t("None came yet"), "new", $_t("Waiting"))}
              {:else if $clock - +new Date(heard) > QUIET_AFTER}
                {@render working(
                  $_t("Messages from devices"),
                  $_t("The last one came {when}", { values: { when: since(heard) } }),
                  "attention",
                  $_t("Quiet"),
                )}
              {:else}
                {@render working(
                  $_t("Messages from devices"),
                  $_t("The last one came {when}", { values: { when: since(heard) } }),
                  "online",
                  $_t("Working"),
                )}
              {/if}
              {#if !data.lastEmail}
                {@render working($_t("Email"), $_t("None was sent yet"), "new", $_t("Waiting"))}
              {:else if data.lastEmail.state === "waiting"}
                {@render working($_t("Email"), $_t("One is waiting to go out"), "new", $_t("Waiting"))}
              {:else if data.lastEmail.state === "sent"}
                {@render working(
                  $_t("Email"),
                  $_t("The last one went out {when}", { values: { when: since(data.lastEmail.at) } }),
                  "online",
                  $_t("Working"),
                )}
              {:else}
                {@render working(
                  $_t("Email"),
                  $_t("The last one failed {when}", { values: { when: since(data.lastEmail.at) } }),
                  "attention",
                  $_t("Needs a look"),
                )}
              {/if}
            </ul>
          {/snippet}
        </Loaded>
      </Panel>
      <Panel title={$_t("Help")}>
        <p>
          {$_t("Write to")}
          <a class="link" href="mailto:info@similie.org">info@similie.org</a>{$_t(
            ", or open an issue in the repository.",
          )}
        </p>
      </Panel>
    {/snippet}
  </Columns>
</Page>
