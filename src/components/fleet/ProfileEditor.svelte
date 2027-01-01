<script lang="ts">
  import Picture from "$components/you/Picture.svelte";
  import LimitsPanel from "$components/problems/LimitsPanel.svelte";
  import { Button, Choices, Field, Panel, Switch } from "$components/ui";
  import {
    _t,
    DeviceProfile,
    UserRoles,
    type ICommandDescription,
    type IDeviceProfile,
    type ISourceRepository,
  } from "$lib";
  import { boardsOf, type Firmware } from "$lib/firmware";
  import {
    addressIn,
    inHex,
    SETTING_KINDS,
    settingsOf,
    twiceIn,
    withSettings,
  } from "$lib/profiles";
  import { limitsFrom, limitsIn } from "$lib/problems";
  import {
    addProfileToStore,
    dropProfileFromStore,
    updateProfileInStore,
  } from "$lib/stores/deviceProfiles";
  import { CloseOutline } from "flowbite-svelte-icons";
  import EditorPage from "./EditorPage.svelte";
  /** The board, its firmware, and what is asked when somebody flashes it. */
  let {
    profile,
    repositories,
    devices,
    functions,
    own,
    finished,
    again,
  }: {
    profile?: IDeviceProfile;
    repositories: ISourceRepository[];
    /** How many use it. */
    devices: number;
    /** What was described for this profile only. */
    functions: ICommandDescription[];
    /** How many devices have a value of their own, by setting. */
    own: Record<string, number>;
    /** The versions of the finished firmware that this Hyphen has. */
    finished: Firmware[];
    again: () => Promise<void>;
  } = $props();

  let name = $state(profile?.name ?? "");
  let offline = $state(profile?.offline || 15);
  let repository = $state(String(profile?.repository ?? ""));
  const boards = boardsOf(finished, profile?.firmware);
  let from = $state<"finished" | "build">(profile?.firmware ? "finished" : "build");
  let board = $state(profile?.firmware || boards[0] || "");
  let cloudFlash = $state(profile?.cloudFlash ?? false);
  let sensorLimit = $state<number | null>(profile?.sensorLimit ?? null);
  let script = $state(profile?.script ?? "");
  let limits = $state(limitsIn(profile?.problems));
  let avatar = $state<any>(profile?.avatar ?? undefined);
  let settings = $state(
    settingsOf(profile?.configSchema, profile?.defConfigSchema),
  );
  let files = $state(
    (profile?.partitions ?? []).map(({ address, type }) => ({
      type,
      text: inHex(address),
    })),
  );

  const twice = $derived(twiceIn(settings));
  const wrong = $derived(
    files.flatMap(({ text }, i) => (addressIn(text) === undefined ? [i] : [])),
  );
  const KINDS: Record<string, string> = {
    string: "Text",
    password: "Password",
    number: "Number",
    boolean: "Yes or no",
    array: "List",
    object: "Group",
    "": "Not asked",
  };
  /** The files of a build, and where they usually go. */
  const FILES = [
    ["bootloader.bin", "Bootloader", "0x1000"],
    ["partitions.bin", "Partition table", "0x8000"],
    ["firmware.bin", "Application", "0x10000"],
    ["ota.bin", "OTA data", "0x590000"],
    ["spiffs.bin", "Spiffs data", "0xb10000"],
  ];

  const values = (): Partial<IDeviceProfile> => ({
    name: name.trim(),
    offline,
    firmware: (from === "finished" && board) || null,
    cloudFlash,
    sensorLimit: sensorLimit || null,
    script,
    problems: limitsFrom($state.snapshot(limits)),
    ...withSettings($state.snapshot(settings)),
    partitions: files.map(({ type, text }) => ({
      type,
      address: addressIn(text) as number,
    })),
    repository: (repository || null) as any,
    avatar: (avatar || null) as any,
  });
</script>

<EditorPage
  api={new DeviceProfile()}
  record={profile}
  title={$_t("Create a profile")}
  about={profile
    ? $_t(
        "{count, plural, =0 {No devices use this profile yet.} one {Used by # device.} other {Used by # devices.}}",
        { values: { count: devices } },
      )
    : $_t("The board, and the firmware that runs on it.")}
  back={{ href: "/admin/devices", label: $_t("Device profiles") }}
  {values}
  {again}
  blocked={(from === "finished" && !board) ||
    !!twice.length ||
    !!wrong.length ||
    (limits.battery.on && limits.battery.until < limits.battery.below)}
  deleting={devices
    ? undefined
    : $_t(
        "No devices use it. The functions described only for it are deleted too, and highlights that come from it show nothing any more.",
      )}
  onsaved={(saved) =>
    profile ? updateProfileInStore(saved) : addProfileToStore(saved)}
  onremoved={() => dropProfileFromStore(profile?.id)}
>
  {#snippet main()}
    <Panel title={$_t("Board and firmware")}>
      <div class="grid items-start gap-5 min-[620px]:grid-cols-2">
        <Field label={$_t("Name")}>
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control"
              required
              maxlength="100"
              bind:value={name}
            />
          {/snippet}
        </Field>
        <Field label={$_t("Counts as offline after, minutes")}>
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control"
              type="number"
              min="1"
              step="1"
              required
              bind:value={offline}
            />
          {/snippet}
        </Field>
        <Field
          label={$_t("Firmware repository")}
          hint={$_t("Where the firmware is built from.")}
        >
          {#snippet children(attributes)}
            <select {...attributes} class="control" bind:value={repository}>
              <option value="">{$_t("None")}</option>
              {#each repositories as { id, name } (id)}
                <option value={id}>{name}</option>
              {/each}
            </select>
          {/snippet}
        </Field>
        <Field
          label={$_t("Most sensors on one device")}
          hint={$_t("Empty is no limit.")}
        >
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control"
              type="number"
              min="1"
              step="1"
              bind:value={sensorLimit}
            />
          {/snippet}
        </Field>
      </div>
      <div class="mt-5 grid gap-5">
        <Choices
          inRow
          legend={$_t("Firmware of its devices")}
          choices={[
            {
              value: "finished",
              label: $_t("Finished firmware"),
              about: $_t("Built and signed once, the same file for every board of a kind. Each keeps its own settings beside it."),
            },
            {
              value: "build",
              label: $_t("A build of its own"),
              about: $_t("Built here for one device at a time, from the repository and the script below."),
            },
          ]}
          bind:value={from}
        />
        {#if from === "finished"}
          <Field
            label={$_t("Kind of board")}
            hint={$_t("The script below still says which settings a board gets. It is also used for a build of its own.")}
            error={boards.length
              ? ""
              : $_t("There is no finished firmware on this Hyphen yet. Look for it or load a file on the page Finished firmware.")}
          >
            {#snippet children(attributes)}
              <select
                {...attributes}
                class="control"
                required
                disabled={!boards.length}
                bind:value={board}
              >
                {#each boards as one (one)}<option value={one}>{one}</option>{/each}
              </select>
            {/snippet}
          </Field>
        {/if}
        <Switch
          label={$_t("Allow over-the-air flashing")}
          hint={$_t("New firmware can be sent to the device over its connection.")}
          bind:checked={cloudFlash}
        />
        <Field
          label={$_t("Build script")}
          hint={$_t("The PlatformIO settings that the firmware is built with.")}
        >
          {#snippet children(attributes)}
            <textarea
              {...attributes}
              class="control font-mono"
              rows="12"
              required
              autocapitalize="off"
              spellcheck="false"
              bind:value={script}
            ></textarea>
          {/snippet}
        </Field>
      </div>
    </Panel>
  {/snippet}
  {#snippet side()}
    <LimitsPanel bind:limits />
    <Panel title={$_t("Settings asked when flashing")}>
      <div class="grid gap-4">
        {#each settings as setting, i (i)}
          <div
            class="grid grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_44px] gap-2 border-b border-hairline pb-4"
          >
            <input
              class="control font-mono"
              aria-label={$_t("Name of the setting")}
              placeholder={$_t("Name of the setting")}
              aria-invalid={twice.includes(i) || undefined}
              required
              autocapitalize="off"
              spellcheck="false"
              bind:value={setting.key}
            />
            <select
              class="control"
              aria-label={$_t("Kind of {name}", { values: { name: setting.key } })}
              bind:value={setting.kind}
            >
              {#each [...SETTING_KINDS, ""] as kind (kind)}
                <option value={kind}>{$_t(KINDS[kind])}</option>
              {/each}
            </select>
            <Button class="px-0!" onclick={() => settings.splice(i, 1)}>
              <CloseOutline class="size-4" aria-hidden="true" />
              <span class="sr-only"
                >{$_t("Remove {name}", { values: { name: setting.key } })}</span
              >
            </Button>
            {#if setting.kind === "boolean"}
              <select
                class="control col-span-2"
                aria-label={$_t("Default of {name}", {
                  values: { name: setting.key },
                })}
                bind:value={setting.text}
              >
                <option value="">{$_t("No default")}</option>
                <option value="true">{$_t("Yes")}</option>
                <option value="false">{$_t("No")}</option>
              </select>
            {:else}
              <input
                class="control col-span-2"
                aria-label={$_t("Default of {name}", {
                  values: { name: setting.key },
                })}
                placeholder={$_t("No default")}
                type={setting.kind === "number" ? "number" : "text"}
                step="any"
                autocapitalize="off"
                autocomplete="off"
                spellcheck="false"
                bind:value={
                  () => setting.text, (typed) => (setting.text = String(typed ?? ""))
                }
              />
            {/if}
            {#if own[setting.key]}
              <p class="col-span-3 text-[13px]/5 text-muted">
                {$_t(
                  "{count, plural, one {# device has a value of its own.} other {# devices have a value of their own.}}",
                  { values: { count: own[setting.key] } },
                )}
              </p>
            {/if}
            {#if twice.includes(i)}
              <p class="col-span-3 text-[13px]/5 text-offline" role="alert">
                {$_t("{name} is in the list twice.", {
                  values: { name: setting.key.trim() },
                })}
              </p>
            {/if}
          </div>
        {:else}
          <p class="text-muted">{$_t("Nothing is asked.")}</p>
        {/each}
        <div>
          <Button
            onclick={() => settings.push({ key: "", kind: "string", text: "" })}
            >{$_t("Add a setting")}</Button
          >
        </div>
        <p class="text-[13px]/5 text-muted">
          {$_t(
            "Managers see these defaults when they flash a device. Leave passwords empty if not everyone should know them.",
          )}
          {$_t(
            "A device can have a value of its own, such as the WiFi of its site. With the kind Password, nobody can read that one again.",
          )}
        </p>
      </div>
    </Panel>
    <Panel title={$_t("Files that are flashed")}>
      <div class="grid gap-2.5">
        {#each files as file, i (i)}
          <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_44px] gap-2">
            <select
              class="control"
              aria-label={$_t("File")}
              required
              bind:value={
                () => file.type,
                (type) => {
                  file.type = type;
                  file.text = FILES.find(([one]) => one === type)?.[2] ?? file.text;
                }
              }
            >
              <option value="" disabled>{$_t("Choose")}</option>
              {#each FILES as [type, label] (type)}
                <option value={type}>{$_t(label)}</option>
              {/each}
              {#if file.type && !FILES.some(([one]) => one === file.type)}
                <option value={file.type}>{file.type}</option>
              {/if}
            </select>
            <input
              class="control font-mono"
              aria-label={$_t("Address in flash")}
              aria-invalid={wrong.includes(i) || undefined}
              placeholder="0x10000"
              required
              bind:value={file.text}
            />
            <Button class="px-0!" onclick={() => files.splice(i, 1)}>
              <CloseOutline class="size-4" aria-hidden="true" />
              <span class="sr-only"
                >{$_t("Remove {name}", { values: { name: file.type } })}</span
              >
            </Button>
          </div>
          {#if wrong.includes(i) && file.text}
            <p class="text-[13px]/5 text-offline" role="alert">
              {$_t("An address looks like 0x10000.")}
            </p>
          {/if}
        {/each}
        <div>
          <Button onclick={() => files.push({ type: "", text: "" })}
            >{$_t("Add a file")}</Button
          >
        </div>
      </div>
    </Panel>
    {#if profile}
      <Panel title={$_t("Functions")}>
        {#snippet aside()}
          <Button
            kind="text"
            href="/admin/devices/commands/new?profile={profile.id}"
            >{$_t("Describe one")}</Button
          >
        {/snippet}
        {#if functions.length}
          <ul class="grid gap-1.5 text-sm">
            {#each functions as one (one.id)}
              <li>
                <a class="link" href="/admin/devices/commands/{one.id}"
                  ><code>{one.name}</code></a
                >
              </li>
            {/each}
          </ul>
        {:else}
          <p class="text-muted">
            {$_t("Nothing was described only for this profile.")}
          </p>
        {/if}
      </Panel>
    {/if}
    <Panel title={$_t("Picture")}>
      <div class="flex items-center gap-3">
        <Picture
          square
          title={$_t("Picture of the board")}
          role={UserRoles.GUEST}
          bind:avatar
        />
        <p class="text-[13px]/5 text-muted">
          {$_t("Helps people find the right board.")}
        </p>
      </div>
    </Panel>
  {/snippet}
</EditorPage>
