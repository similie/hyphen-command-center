<script lang="ts">
  import { Button, Panel } from "$components/ui";
  import { _t, type IDevice } from "$lib";
  import { CheckOutline } from "flowbite-svelte-icons";
  /** What a new install shows until the first device reports. The steps tick themselves off. */
  let {
    device,
    sensors = 0,
    oncreate,
  }: { device?: IDevice; sensors?: number; oncreate: () => void } = $props();

  type Step = {
    title: string;
    help?: string;
    done: boolean;
    label?: string;
    href?: string;
  };
  const at = $derived(device ? `/devices/${device.id}` : "");
  const steps = $derived<Step[]>([
    // Nobody gets this far with the password from the log.
    { title: "Secure the admin account", done: true },
    {
      title: "Create a device",
      help: "Give it a name and pick the board it runs on.",
      done: !!device,
      label: "Create a device",
    },
    {
      title: "Say what it measures",
      help: "Add its sensors. Highlights then say what their values mean.",
      done: sensors > 0,
      label: "Add sensors",
      href: `${at}?open=integrations`,
    },
    {
      title: "Place it on the map",
      help: "Latitude and longitude, from your phone or a survey.",
      done: device?.lat != null && device?.lng != null,
      label: "Set location",
      href: `${at}?open=details`,
    },
    {
      title: "Flash it and wait for the first payload",
      help: "Connect the board over USB. It appears here as soon as it reports.",
      done: !!device?.lastTouched,
      label: "Flash utilities",
      href: `${at}?open=flash`,
    },
  ]);
  const now = $derived(steps.findIndex(({ done }) => !done));
  const count = $derived(steps.filter(({ done }) => done).length);
</script>

<Panel title={$_t("Get started")} flush>
  {#snippet aside()}
    <span class="text-[13px]/5 text-muted"
      >{$_t("{done} of {total}", {
        values: { done: count, total: steps.length },
      })}</span
    >
  {/snippet}
  <ol class="py-1.5">
    {#each steps as step, i (step.title)}
      <li
        class="flex gap-3 px-3.5 py-3"
        aria-current={i === now ? "step" : undefined}
      >
        <span
          aria-hidden="true"
          class="grid size-6 flex-none place-items-center rounded-full border text-[13px]/none font-medium {step.done
            ? 'border-on bg-on text-on-brand'
            : i === now
              ? 'border-ink bg-ink text-ground'
              : 'border-border-strong text-muted'}"
        >
          {#if step.done}<CheckOutline class="size-4" />{:else}{i + 1}{/if}
        </span>
        <div>
          <h3 class="text-[15px]/6! {i === now ? '' : 'font-normal! text-muted'}">
            {$_t(step.title)}
            {#if step.done}<span class="sr-only">{$_t("Done")}</span>{/if}
          </h3>
          {#if i === now}
            <p class="text-[13px]/5 text-muted">{$_t(step.help ?? "")}</p>
            <Button
              kind="main"
              class="mt-3"
              href={step.href}
              onclick={step.href ? undefined : oncreate}
              >{$_t(step.label ?? "")}</Button
            >
          {/if}
        </div>
      </li>
    {/each}
  </ol>
  <p class="border-t border-hairline px-3.5 py-3 text-[13px]/5 text-muted">
    {$_t("Need the hardware?")}
    <a
      class="text-ink underline decoration-border-strong underline-offset-4 hover:decoration-ink"
      href="https://github.com/similie/hyphen-elemental"
      target="_blank"
      rel="noopener">{$_t("Build a Hyphen Elemental")}</a
    >
    {$_t("or bring your own ESP32.")}
  </p>
</Panel>
