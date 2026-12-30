<script lang="ts">
  import { App as Phone } from "@capacitor/app";
  import { Capacitor } from "@capacitor/core";
  import { Network } from "@capacitor/network";
  import { _t } from "$lib/i18n";
  import { readTheme } from "$lib/theme";
  import { Account } from "./account.svelte";
  import { Lock } from "./lock.svelte";
  import { FieldVisit, type Screen } from "./visit.svelte";
  import { Button } from "./ui";
  import AccountSheet from "./screens/AccountSheet.svelte";
  import Change from "./screens/Change.svelte";
  import Check from "./screens/Check.svelte";
  import CodeBox from "./screens/CodeBox.svelte";
  import Find from "./screens/Find.svelte";
  import Leave from "./screens/Leave.svelte";
  import Level from "./screens/Level.svelte";
  import Locked from "./screens/Locked.svelte";
  import Log from "./screens/Log.svelte";
  import Lost from "./screens/Lost.svelte";
  import Pair from "./screens/Pair.svelte";
  import SignIn from "./screens/SignIn.svelte";

  const lock = new Lock();
  const account = new Account(lock.isSecure);
  const visit = new FieldVisit(account);
  let showsAccount = $state(false);

  const start = async () => {
    readTheme();
    await account.load();
    await lock.start(!!account.person);
    account.online = (await Network.getStatus()).connected;
    await Network.addListener("networkStatusChange", ({ connected }) => {
      account.online = connected;
      if (connected) account.freshen();
    });
    await Phone.addListener("pause", lock.left);
    await Phone.addListener("resume", () => {
      void lock.back(!!account.person);
      void account.checkPhone();
      if (account.online) account.freshen();
      if (visit.screen === "find") void visit.look();
    });
    if (Capacitor.getPlatform() === "android") {
      await Phone.addListener("backButton", () => {
        if (showsAccount) showsAccount = false;
        else if (!visit.goBack()) void Phone.minimizeApp();
      });
    }
    void account.sync();
  };
  void start();

  // Looking starts once there are devices to look for.
  const canLook = $derived(!!visit.kit?.radio);
  $effect(() => {
    if (canLook) void visit.look();
  });

  const inside = $derived(visit.practicing || (!!account.person && !!account.bag));
  const DURING: Screen[] = ["check", "level", "log", "change"];
  const TABS: { screen: Screen; label: string }[] = [
    { screen: "check", label: "Check" },
    { screen: "level", label: "Level" },
    { screen: "log", label: "Log" },
    { screen: "change", label: "Change" },
  ];
  const isDuring = $derived(DURING.includes(visit.screen));
  // A new screen starts at its top, and a screen reader hears its name.
  let page = $state<HTMLElement>();
  $effect(() => {
    void visit.screen;
    scrollTo(0, 0);
    page?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  });
</script>

{#if account.ready && lock.decided}
  <div class="mx-auto flex min-h-dvh max-w-[560px] flex-col">
    {#if visit.kit?.pretend && inside}
      <aside
        class="bg-warn px-5 pt-[calc(6px+env(safe-area-inset-top))] pb-1.5 text-center text-sm font-medium text-ground"
        aria-label={$_t("Not a real visit")}
      >
        {visit.practicing
          ? $_t("Practice. No real device, and nothing is sent.")
          : $_t("Test version. This phone plays the devices.")}
      </aside>
    {:else}
      <div class="h-[env(safe-area-inset-top)] flex-none"></div>
    {/if}

    {#if isDuring}
      <header
        class="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-hairline bg-raised px-5 py-3.5"
      >
        <div class="min-w-0">
          <p class="truncate text-lg font-medium">{visit.device?.device.name}</p>
          <p class="flex items-center gap-2 text-[15px] text-muted">
            <span class="size-2 flex-none rounded-full bg-on" aria-hidden="true"
            ></span>{$_t("Connected by Bluetooth")}
          </p>
        </div>
        <Button onclick={() => (visit.screen = "leave")}>{$_t("Leave")}</Button>
      </header>
    {/if}

    <main bind:this={page} class="grid flex-1 content-start gap-3.5 px-5 pt-[18px] pb-6">
      {#if !inside}
        <SignIn {account} practise={() => visit.practise(true)} />
      {:else if visit.screen === "find"}
        <Find {account} {visit} openAccount={() => (showsAccount = true)} />
      {:else if visit.screen === "pair"}
        <Pair {visit} />
      {:else if visit.screen === "check"}
        <Check {visit} />
      {:else if visit.screen === "level"}
        <Level {visit} />
      {:else if visit.screen === "log"}
        <Log {visit} />
      {:else if visit.screen === "change"}
        <Change {visit} />
      {:else if visit.screen === "leave"}
        <Leave {account} {visit} />
      {:else}
        <Lost {visit} />
      {/if}
    </main>

    {#if isDuring}
      <nav
        aria-label={$_t("This device")}
        class="sticky bottom-0 z-10 grid grid-cols-4 border-t border-hairline bg-raised pb-[env(safe-area-inset-bottom)]"
      >
        {#each TABS as { screen, label } (screen)}
          <button
            type="button"
            class="min-h-[62px] border-t-2 font-medium {visit.screen === screen
              ? 'border-ink text-ink'
              : 'border-transparent text-muted'}"
            aria-current={visit.screen === screen ? "page" : undefined}
            onclick={() => visit.show(screen)}>{$_t(label)}</button
          >
        {/each}
      </nav>
    {/if}
  </div>
  <CodeBox {visit} />
  {#if account.person}
    <AccountSheet bind:open={showsAccount} {account} {visit} />
  {/if}
  {#if lock.locked}<Locked {lock} />{/if}
{/if}
