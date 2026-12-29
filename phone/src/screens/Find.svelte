<script lang="ts">
  import { Button, Message } from "../ui";
  import { _t } from "$lib/i18n";
  import { calledSo, type Carried } from "$lib/field/bag";
  import { nameOf } from "$lib/field/pairing";
  import { isNight, showTheme } from "$lib/theme";
  import { ago } from "$lib/time-zones";
  import type { Account } from "../account.svelte";
  import type { FieldVisit } from "../visit.svelte";
  let {
    account,
    visit,
    openAccount,
  }: { account: Account; visit: FieldVisit; openAccount: () => void } = $props();

  const FEW = 5;
  const kit = $derived(visit.kit!);
  const devices = $derived(kit.bag.devices);
  let search = $state("");
  let shown = $state("");
  const siteOf = ({ device }: Carried) =>
    kit.bag.sites.find(({ id }) => id === device.site)?.name;
  const under = (one: Carried) =>
    [nameOf(one.device.identity), siteOf(one)].filter(Boolean).join(", ");
  const matches = $derived.by(() => {
    const words = search.trim().toLowerCase();
    return devices
      .filter((one) =>
        `${one.device.name} ${under(one)} ${one.device.identity}`
          .toLowerCase()
          .includes(words),
      )
      .sort((a, b) => a.device.name.localeCompare(b.device.name));
  });
  const visitTo = (id: unknown) =>
    kit.bag.visits.find(({ device }) => device === id);
  const say = ({ main }: Carried) =>
    main && main.value !== null
      ? `${main.value.toFixed(main.decimals)} ${main.unit}`
      : "";
</script>

<header class="flex items-center justify-between gap-3">
  <h1 tabindex="-1" class="text-[34px] outline-none!">{$_t("Nearby")}</h1>
  <div class="flex gap-2.5">
    <Button class="big" onclick={() => showTheme($isNight ? "light" : "dark")}
      >{$isNight ? $_t("Bright sun") : $_t("Night")}</Button
    >
    {#if visit.practicing}
      <Button class="big" onclick={() => visit.practise(false)}>{$_t("Stop")}</Button>
    {:else}
      <Button class="big" aria-label={$_t("Your account")} onclick={openAccount}
        >{account.person?.name.trim()[0]?.toUpperCase() ?? "?"}</Button
      >
    {/if}
  </div>
</header>

{#if visit.saved}
  <Message title={$_t("Visit to {name} saved", { values: { name: visit.saved } })}>
    {visit.practicing
      ? $_t("It was practice, so it isn't kept.")
      : account.mine.length
        ? $_t("It is on this phone, and goes to Command Center when it can.")
        : $_t("Command Center has it.")}
  </Message>
{/if}
{#if !visit.practicing}
  {#if account.signedOut}
    <Message kind="warning" title={$_t("Sign in again to stay up to date")}>
      {$_t("Your devices still work. {count, plural, =0 {} one {One visit waits here.} other {# visits wait here.}}", {
        values: { count: account.mine.length },
      })}
      {#snippet actions()}
        <Button onclick={openAccount}>{$_t("Sign in")}</Button>
      {/snippet}
    </Message>
  {:else if !account.online}
    <p class="rounded-[10px] bg-tint px-3.5 py-3 text-[15px]/[22px]">
      {$_t(
        "No signal here. Your {count, plural, one {saved device still works} other {# saved devices still work}}.",
        { values: { count: devices.length } },
      )}
    </p>
  {/if}
  {#if account.draft}
    <Message
      kind="warning"
      title={$_t("Your visit to {name} isn't finished", {
        values: { name: account.draft.visit.name },
      })}
    >
      {$_t("Connect again to go on with it, or finish it now.")}
      {#snippet actions()}
        <Button onclick={() => visit.resume()}>{$_t("Finish it")}</Button>
      {/snippet}
    </Message>
  {/if}
{/if}

<div class="grid grid-cols-[108px_1fr] items-center gap-[18px] py-2.5">
  <svg class="size-[108px]" viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="52" fill="none" stroke="var(--color-hairline)" stroke-width="6" />
    <circle
      class="turn"
      cx="60"
      cy="60"
      r="52"
      fill="none"
      stroke="var(--color-on)"
      stroke-width="6"
      stroke-linecap="round"
      stroke-dasharray="327"
      stroke-dashoffset="90"
      transform="rotate(-90 60 60)"
    />
    <circle cx="60" cy="60" r="26" fill="var(--color-tint)" />
    <text x="60" y="66" text-anchor="middle" fill="var(--color-ink)" font-size="17" font-weight="500">3 s</text>
  </svg>
  <div>
    <h2 class="leading-[26px]">{$_t("Hold the button on the device")}</h2>
    <p class="mt-1 text-[15px] text-muted">
      {$_t("Then wait for it to appear below. It stays findable for 5 minutes.")}
    </p>
  </div>
</div>
{#if visit.practicing}
  <Button class="big" onclick={() => kit.hold?.(devices[0])}
    >{$_t("Hold the button for me")}</Button
  >
{/if}

<h2 class="mt-2 text-[15px]">{$_t("Found")}</h2>
{#if visit.scanProblem}
  <Message kind="problem" title={visit.scanProblem}>
    {#snippet actions()}
      <Button onclick={() => visit.look()}>{$_t("Try again")}</Button>
    {/snippet}
  </Message>
{:else if !kit.radio}
  <p class="text-muted">
    {$_t("A browser can't look for devices. Install the app on a phone, or practice.")}
  </p>
{/if}
<ul class="grid gap-2.5" aria-live="polite">
  {#each visit.found as near (near.name)}
    {@const known = calledSo(devices, near.name)}
    {#each known as one (one.device.id)}
      <li class="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-raised px-4 py-3.5">
        <div class="min-w-0">
          <p class="font-medium">{one.device.name}</p>
          <p class="text-[15px] text-muted">
            {kit.keyOf(one)
              ? under(one)
              : $_t("Command Center has no key for it, so this phone can't pair with it")}
          </p>
        </div>
        {#if kit.keyOf(one)}
          <Button kind="main" class="big" onclick={() => visit.choose(one, near)}
            >{$_t("Connect")}<span class="sr-only">&nbsp;{one.device.name}</span></Button
          >
        {/if}
      </li>
    {:else}
      <li class="rounded-xl border border-hairline bg-raised px-4 py-3.5 text-muted">
        <p class="font-medium">{near.name}</p>
        <p class="text-[15px]">{$_t("Not one of your devices")}</p>
      </li>
    {/each}
  {:else}
    {#if kit.radio && !visit.scanProblem}
      <li class="text-muted">{$_t("Nothing yet")}</li>
    {/if}
  {/each}
</ul>

{#if !visit.practicing}
  <h2 class="mt-2 text-[15px]">{$_t("Your devices")}</h2>
  {#if devices.length > FEW}
    <input
      class="control"
      type="search"
      aria-label={$_t("Search your devices")}
      placeholder={$_t("Name, site or number")}
      bind:value={search}
    />
  {/if}
  <ul class="grid gap-2.5">
    {#each matches.slice(0, FEW) as one (one.device.id)}
      {@const id = String(one.device.id)}
      {@const last = visitTo(id)}
      <li class="rounded-xl border border-hairline bg-raised">
        <button
          type="button"
          class="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
          aria-expanded={shown === id}
          onclick={() => (shown = shown === id ? "" : id)}
        >
          <span class="min-w-0">
            <span class="block font-medium">{one.device.name}</span>
            <span class="block text-[15px] text-muted">{under(one)}</span>
          </span>
          <span class="flex-none text-[15px] text-muted">{say(one)}</span>
        </button>
        {#if shown === id}
          <div class="grid gap-2 border-t border-hairline px-4 py-3.5 text-[15px]/6 text-muted">
            <p>
              {one.heardAt
                ? $_t("Heard {when}", { values: { when: ago(one.heardAt, visit.now) } })
                : $_t("Never heard")}
            </p>
            {#if last}
              <p>
                {$_t("Last visit {when}, {name}", {
                  values: { when: ago(last.endedAt, visit.now), name: last.personName },
                })}
              </p>
              {#if last.note}<p class="break-words whitespace-pre-line text-ink">{last.note}</p>{/if}
            {:else}
              <p>{$_t("No visits yet")}</p>
            {/if}
            {#if kit.hold && kit.keyOf(one)}
              <Button class="big" onclick={() => kit.hold?.(one)}
                >{$_t("Hold its button")}</Button
              >
            {/if}
          </div>
        {/if}
      </li>
    {:else}
      <li class="text-muted">
        {search ? $_t("None of your devices match") : $_t("There are no devices yet")}
      </li>
    {/each}
  </ul>
  {#if matches.length > FEW}
    <p class="text-[15px] text-muted">
      {$_t("And {count} more. Search to find one.", {
        values: { count: matches.length - FEW },
      })}
    </p>
  {/if}
  <p class="text-[15px] text-muted">
    {$_t("New: this app hasn't been tried on a real device yet.")}
  </p>
{/if}

<style>
  .turn {
    animation: turn 3s linear infinite;
  }
  @keyframes turn {
    from {
      stroke-dashoffset: 327;
    }
    to {
      stroke-dashoffset: 0;
    }
  }
</style>
