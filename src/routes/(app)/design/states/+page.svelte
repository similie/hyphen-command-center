<script lang="ts">
  import { DeviceModel, fleetQuiet, UserApi, type IDevice } from "$lib";
  import { loseConnection } from "$lib/stores/connection";
  import GetStarted from "$components/models/current/devices/GetStarted.svelte";
  import SaveDevice from "$components/models/current/devices/SaveDevice.svelte";
  import { Toast } from "$components/toasts";
  import { Button, Panel } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import { DESIGN } from "../tabs";

  // Only for developers, so these words are not translated.
  type Item = {
    name: string;
    text?: string;
    href?: string;
    show?: () => unknown;
  };

  const MINUTE = 60_000;
  const endSession = async () => {
    await new UserApi().logout();
    // This request waits for the new session, and then gets its answer.
    const { totalDevices } = await new DeviceModel().pullStatistics();
    Toast.info(`The request that waited found ${totalDevices} devices`);
  };

  // Not a device in the database, so nothing real gets changed.
  let device = $state({
    id: "sample",
    name: "Ayung river",
    notes: "Below the weir, left bank.",
  } as unknown as IDevice);
  const pretendApi = {
    find: () => ({
      fetchOne: async () => ({
        ...$state.snapshot(device),
        notes: "Below the weir, left bank. New antenna.",
      }),
    }),
    update: async () => [],
    setTimezone: async () => ({}),
  } as unknown as DeviceModel;
  let saver = $state<SaveDevice>();
  const clash = async () => {
    const saved = await saver?.save({
      notes: "Below the weir, left bank. Gate code changed.",
    });
    Toast.info(saved ? `Saved: ${device.notes}` : "Still editing");
  };

  let step = $state(0);
  const started = $derived(
    step
      ? ({
          id: "sample",
          name: "Ayung river",
          ...(step > 2 ? { lat: -8.5, lng: 115.2 } : {}),
          ...(step > 3 ? { lastTouched: new Date() } : {}),
        } as unknown as IDevice)
      : undefined,
  );

  const connection: Item[] = [
    {
      name: "No internet",
      text: "The page keeps what it has, says how old it is and tries again.",
      show: () => loseConnection(true),
    },
    {
      name: "Command Center does not answer",
      text: "There is a network, but the server is away.",
      show: () => loseConnection(false),
    },
    {
      name: "No messages from any device",
      text: "The website works, but the message broker has gone quiet. Until the next look at the fleet, within a minute.",
      show: () => fleetQuiet.set(Date.now() - 12.5 * MINUTE),
    },
    {
      name: "A list that is slow to load",
      text: "Shapes first, then an explanation after ten seconds.",
      href: "/design/states/slow",
    },
    {
      name: "A page that is slow to open",
      text: "It takes 14 seconds. The notice comes after ten.",
      href: "/design/states/slow-page",
    },
  ];
  const person: Item[] = [
    {
      name: "Signed out while working",
      text: "Really signs you out, everywhere. A request waits until you are back.",
      show: endSession,
    },
    {
      name: "Two people change a device at once",
      text: "Nobody's work is lost without them choosing.",
      show: clash,
    },
  ];
  const pages: Item[] = [
    { name: "Not found (404)", href: "/nowhere" },
    {
      name: "Device removed (404)",
      href: "/devices/00000000-0000-4000-8000-000000000000",
    },
    { name: "Not allowed (403)", href: "/error/403" },
    { name: "Not signed in (401)", href: "/error/401" },
    { name: "Server error (500)", href: "/design/states/broken" },
  ];
  const signingIn: Item[] = [
    { name: "Sign in", href: "/signin" },
    { name: "Sign-in code", href: "/account/otp" },
    { name: "Create an account", href: "/account" },
    { name: "Forgotten password", href: "/account/forgot-password" },
    { name: "New password", href: "/password" },
    {
      name: "A link that ran out",
      href: "/account/forgot-password/an-old-link",
    },
  ];
</script>

{#snippet list(title: string, items: Item[])}
  <Panel {title} flush>
    {#each items as { name, text, href, show } (name)}
      <div
        class="flex items-center justify-between gap-4 border-b border-hairline px-3.5 py-3 last:border-b-0"
      >
        <div>
          <h3>{name}</h3>
          {#if text}<p class="text-[13px]/5 text-muted">{text}</p>{/if}
        </div>
        <Button {href} onclick={show}>Show</Button>
      </div>
    {/each}
  </Panel>
{/snippet}

<SaveDevice bind:this={saver} {device} api={pretendApi} />

<Page
  title="When things go wrong"
  back={{ href: "/", label: "Fleet" }}
  tabs={DESIGN}
>
  {#snippet lead()}Each one says what happened, whether the devices are fine,
    and what to do next.{/snippet}
  <Columns>
    {#snippet main()}
      {@render list("The connection", connection)}
      {@render list("Someone at work", person)}
    {/snippet}
    {#snippet side()}
      {@render list("A page", pages)}
      {@render list("Signing in", signingIn)}
      <GetStarted
        device={started}
        sensors={step > 1 ? 2 : 0}
        oncreate={() => (step = 1)}
      />
      <Button onclick={() => (step = (step + 1) % 5)}
        >Next step of the first run</Button
      >
    {/snippet}
  </Columns>
</Page>
