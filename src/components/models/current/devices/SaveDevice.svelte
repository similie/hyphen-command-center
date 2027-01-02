<script lang="ts" module>
  import type { IDevice } from "$lib";
  export type DeviceChanges = Partial<
    Pick<
      IDevice,
      | "name"
      | "notes"
      | "profile"
      | "site"
      | "lat"
      | "lng"
      | "elevation"
      | "tzOffsetHours"
    >
  >;
  type Name = keyof DeviceChanges;
</script>

<script lang="ts">
  import { Button, Dialog } from "$components/ui";
  import { _t, clashes, DeviceModel, type ISite } from "$lib";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
  /**
   * Saves changes to a device. If someone else changed the same thing since
   * this page read it, the person chooses which one to keep.
   */
  let {
    device,
    sites = [],
    api = new DeviceModel(),
  }: {
    device: IDevice;
    sites?: ISite[];
    api?: Pick<DeviceModel, "find" | "update" | "setTimezone">;
  } = $props();

  /** What is chosen as one. Half of someone else's location is nowhere. */
  const PARTS: { label: string; fields: Name[] }[] = [
    { label: "Name", fields: ["name"] },
    { label: "Notes", fields: ["notes"] },
    { label: "Device profile", fields: ["profile"] },
    { label: "Site", fields: ["site"] },
    { label: "Location", fields: ["lat", "lng"] },
    { label: "Elevation", fields: ["elevation"] },
    { label: "Clock of the device", fields: ["tzOffsetHours"] },
  ];
  const NAMES = PARTS.flatMap(({ fields }) => fields);

  const only = (values: DeviceChanges, names: Name[] = NAMES) =>
    Object.fromEntries(
      names
        .filter((name) => name in values)
        .map((name) => [name, values[name] ?? null]),
    ) as DeviceChanges;

  // What this page showed before anyone here changed something.
  let before = only($state.snapshot(device) as IDevice);

  type Clash = {
    label: string;
    fields: Name[];
    ours: DeviceChanges;
    theirs: DeviceChanges;
    keep: "ours" | "theirs";
  };
  let found = $state<Clash[]>([]);
  let open = $state(false);
  let decide: ((answer: boolean) => void) | undefined;

  const shown = (values: DeviceChanges, fields: Name[]) => {
    const words = fields.map((field) => {
      const value = values[field];
      const named = { profile: $DeviceProfileStore, site: sites }[
        field as string
      ]?.find(({ id }) => id === value);
      return named ? named.name : String(value ?? "");
    });
    return words.filter(Boolean).join(", ") || $_t("Nothing");
  };
  const settle = (answer: boolean) => {
    decide?.(answer);
    decide = undefined;
    open = false;
  };

  /** Gives back whether it was saved. False is when they want to keep editing. */
  export const save = async (changes: DeviceChanges): Promise<boolean> => {
    const fresh = await api.find({ id: device.id }).fetchOne();
    if (!fresh) throw new Error("This device was removed");
    const now = only(fresh);
    const clashing = clashes(before, changes, now);
    found = PARTS.filter(({ fields }) =>
      fields.some((field) => clashing.includes(field)),
    ).map((part) => ({
      ...part,
      ours: only(changes, part.fields),
      theirs: only(now, part.fields),
      keep: "ours",
    }));
    if (found.length) {
      open = true;
      if (!(await new Promise<boolean>((resolve) => (decide = resolve))))
        return false;
    }
    const theirs = found
      .filter(({ keep }) => keep === "theirs")
      .flatMap(({ fields }) => fields);
    const { tzOffsetHours, ...others } = only(
      changes,
      NAMES.filter((name) => name in changes && !theirs.includes(name)),
    );
    if (Object.keys(others).length) await api.update({ id: device.id }, others);
    // The device has to hear about this one too.
    if (typeof tzOffsetHours === "number")
      await api.setTimezone(device, tzOffsetHours);
    before = {
      ...now,
      ...others,
      ...(tzOffsetHours === undefined ? {} : { tzOffsetHours }),
    };
    Object.assign(device, before);
    return true;
  };
</script>

<Dialog
  bind:open
  keep
  title={$_t("Someone else changed this")}
  onclose={() => settle(false)}
>
  <div class="grid gap-5">
    <p class="text-muted">
      {$_t(
        "It was saved while you were editing. Choose what to keep.",
      )}
    </p>
    {#each found as clash, i (clash.label)}
      <fieldset class="grid gap-2">
        <legend class="mb-2 font-medium">{$_t(clash.label)}</legend>
        {#each [{ value: "ours", label: "Yours", values: clash.ours }, { value: "theirs", label: "Theirs", values: clash.theirs }] as choice (choice.value)}
          <label
            class="flex cursor-pointer items-start gap-3 rounded-lg border border-hairline px-3.5 py-3 has-checked:border-ink"
          >
            <input
              type="radio"
              name="clash-{i}"
              class="mt-1 size-4 flex-none border-border-strong bg-surface text-on"
              value={choice.value}
              bind:group={clash.keep}
            />
            <span class="min-w-0">
              <b class="font-medium">{$_t(choice.label)}</b>
              <span class="block break-words whitespace-pre-wrap text-muted"
                >{shown(choice.values, clash.fields)}</span
              >
            </span>
          </label>
        {/each}
      </fieldset>
    {/each}
  </div>
  {#snippet footer()}
    <Button onclick={() => settle(false)}>{$_t("Keep editing")}</Button>
    <Button kind="main" onclick={() => settle(true)}
      >{$_t("Save my choice")}</Button
    >
  {/snippet}
</Dialog>
