<script lang="ts">
  import { Toast } from "$components/toasts";
  import {
    Button,
    DataTable,
    Dialog,
    Drawer,
    EmptyState,
    Field,
    Message,
    Panel,
    Status,
    Strip,
    Switch,
    Tabs,
  } from "$components/ui";
  import { Columns, Page } from "$layouts";

  import { DESIGN } from "./tabs";

  // Only for developers, so these words are not translated.
  let dialog = $state(false);
  let drawer = $state(false);
  let tab = $state("overview");
  let on = $state(true);
  const colours =
    "ground surface raised tint hairline border-strong muted ink brand brand-text on offline warn fill".split(
      " ",
    );
</script>

<Strip warning>
  <b class="font-medium">The connection is gone.</b> What you see is from 12:04.
  {#snippet actions()}<Button>Try again</Button>{/snippet}
</Strip>

<Page title="Components" back={{ href: "/", label: "Fleet" }} tabs={DESIGN}>
  {#snippet lead()}The shared parts, in the colours you have chosen now.{/snippet}
  {#snippet actions()}
    <Button onclick={() => (dialog = true)}>Open a dialog</Button>
    <Button kind="main" onclick={() => (drawer = true)}>Open a drawer</Button>
  {/snippet}
  <Columns>
    {#snippet main()}
      <Panel title="Colours">
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-3">
          {#each colours as name (name)}
            <li class="text-[13px]/5 text-muted">
              <span
                class="mb-1 block h-10 rounded-lg border border-hairline"
                style="background:var(--color-{name})"
              ></span>{name}
            </li>
          {/each}
        </ul>
      </Panel>
      <Panel title="Buttons">
        <div class="flex flex-wrap items-center gap-2.5">
          <Button kind="main">Main</Button>
          <Button>Plain</Button>
          <Button kind="destructive">Remove device</Button>
          <Button kind="text">Text</Button>
          <Button disabled>Off</Button>
          <Button href="/devices">A link</Button>
          <Button onclick={() => Toast.success("Saved")}>Message</Button>
          <Button onclick={() => Toast.error("That did not work")}>Problem</Button>
        </div>
      </Panel>
      <div>
        <Tabs
          label="Example"
          panel="example-panel"
          bind:current={tab}
          tabs={[
            { label: "Overview", value: "overview" },
            { label: "Sensors", value: "sensors" },
            { label: "Controls", value: "controls" },
          ]}
        />
        <div id="example-panel" role="tabpanel" class="py-4">
          This is {tab}.
        </div>
      </div>
      <Panel title="Table" flush>
        <DataTable caption="Example" columns={["Name", "Status", "Last heard"]}>
          <tr>
            <td data-label="Name">Jangkok river</td>
            <td data-label="Status"><Status kind="online">Online</Status></td>
            <td data-label="Last heard">1 minute ago</td>
          </tr>
          <tr>
            <td data-label="Name">Negara</td>
            <td data-label="Status">
              <Status kind="attention">Battery low</Status>
            </td>
            <td data-label="Last heard">4 minutes ago</td>
          </tr>
          <tr>
            <td data-label="Name">Versailles</td>
            <td data-label="Status"><Status kind="offline">Offline</Status></td>
            <td data-label="Last heard">3 hours ago</td>
          </tr>
          <tr>
            <td data-label="Name">Ubud</td>
            <td data-label="Status"
              ><Status kind="new">Never connected</Status></td
            >
            <td data-label="Last heard">Never</td>
          </tr>
        </DataTable>
      </Panel>
      <Panel title="Loading" flush>
        <DataTable
          caption="Example"
          columns={["Name", "Status", "Last heard"]}
          loading="Loading">{""}</DataTable
        >
      </Panel>
    {/snippet}
    {#snippet side()}
      <Panel title="Fields">
        <div class="grid gap-4">
          <Field label="Name" hint="People see this everywhere.">
            {#snippet children(field)}
              <input {...field} class="control" value="Jangkok river" />
            {/snippet}
          </Field>
          <Field label="Identity" error="Another device has this identity.">
            {#snippet children(field)}
              <input {...field} class="control" value="e00fce68" />
            {/snippet}
          </Field>
          <Field label="Profile">
            {#snippet children(field)}
              <select {...field} class="control"
                ><option>Elemental 4G logger</option></select
              >
            {/snippet}
          </Field>
          <Switch
            label="Send to the archive"
            hint="New messages only."
            bind:checked={on}
          />
          <Switch label="Not available" disabled />
        </div>
      </Panel>
      <Message title="A new version is ready"
        >Your devices keep working while you update.</Message
      >
      <Message kind="warning" title="Two people are editing this">
        Pia saved a change a minute ago.
      </Message>
      <Message kind="problem" title="The list did not load">
        Your devices are not affected.
        {#snippet actions()}<Button>Try again</Button>{/snippet}
      </Message>
      <Panel flush>
        <EmptyState
          title="No devices yet"
          text="Create one, add its sensors, then flash the board."
        >
          {#snippet actions()}<Button>Create a device</Button>{/snippet}
        </EmptyState>
      </Panel>
    {/snippet}
  </Columns>
</Page>

<Dialog bind:open={dialog} title="Remove Jangkok river?">
  <p>It stops appearing here. Its messages are kept.</p>
  {#snippet footer()}
    <Button onclick={() => (dialog = false)}>Cancel</Button>
    <Button kind="destructive" onclick={() => (dialog = false)}
      >Remove device</Button
    >
  {/snippet}
</Dialog>
<Drawer bind:open={drawer} title="Create a device">
  <Field label="Name">
    {#snippet children(field)}<input {...field} class="control" />{/snippet}
  </Field>
</Drawer>
