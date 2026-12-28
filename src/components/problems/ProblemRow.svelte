<script lang="ts">
  import { Status } from "$components/ui";
  import { _t, clock, type IDevice, type IDeviceProblem, type ISite } from "$lib";
  import { lasted, said, TITLES } from "$lib/problems";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** One problem in a list. It opens next to the list. */
  let {
    problem,
    device,
    site,
    chosen,
  }: {
    problem: IDeviceProblem;
    /** Until its device was read, there is no name. */
    device?: IDevice;
    site?: ISite;
    chosen: boolean;
  } = $props();
  const what = $derived(said(problem, $clock, $locale ?? undefined));
</script>

<a
  href="/events?problem={problem.id}"
  data-sveltekit-noscroll
  data-sveltekit-keepfocus
  aria-current={chosen ? "true" : undefined}
  class="grid gap-x-4 gap-y-1 px-3.5 py-3 no-underline hover:bg-tint min-[620px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,8rem)] {chosen
    ? 'bg-tint'
    : ''}"
>
  <span class="min-w-0">
    <span class="block font-medium">
      {#if problem.endedAt}{$_t(TITLES[problem.kind])}
      {:else}<Status kind={problem.kind === "offline" ? "offline" : "attention"}
          >{$_t(TITLES[problem.kind])}</Status
        >{/if}
    </span>
    <span class="block text-[13px]/5 text-muted [overflow-wrap:anywhere]">
      {problem.endedAt
        ? $_t("Lasted {time}", {
            values: { time: lasted(problem, $locale ?? undefined) },
          })
        : $_t(what.text, { values: what.values })}
    </span>
  </span>
  <span class="min-w-0">
    <span class="block font-medium [overflow-wrap:anywhere]">{device?.name ?? "…"}</span>
    <span class="block text-[13px]/5 text-muted"
      >{site?.name ?? (device ? $_t("Without a site") : "")}</span
    >
  </span>
  <span class="text-[13px]/5 text-muted min-[620px]:text-right">
    <span class="min-[620px]:block"
      >{ago(
        problem.endedAt ?? problem.startedAt,
        $clock,
        $locale ?? undefined,
      )}</span
    >{#if problem.takenName || !problem.endedAt}<span class="min-[620px]:hidden"
        >,&nbsp;</span
      ><span class="min-[620px]:block {problem.takenName ? 'text-ink' : ''}"
        >{problem.takenName ?? $_t("Nobody yet")}</span
      >{/if}
  </span>
</a>
