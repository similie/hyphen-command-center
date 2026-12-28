<script lang="ts">
  import { _t, clock, preferences } from "$lib";
  import { LOOKS, rampOf } from "$lib/fleet-map/style";
  import { wordsFor } from "$lib/highlights";
  import type { Fleet } from "$lib/open-fleet.svelte";
  import { TITLES } from "$lib/problems";
  import { isNight } from "$lib/theme";
  import { ago, timeIn } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** What is true of the devices now, or at the moment of the replay. */
  let { fleet, zone, title }: { fleet: Fleet; zone: string; title: string } =
    $props();

  const said = $derived(fleet.headline);
  const list = (names: string[]) =>
    new Intl.ListFormat($locale ?? undefined).format(names);
  const off = $derived(
    said.names.length
      ? $_t("{names} {count, plural, one {is} other {are}} offline.", {
          values: { names: list(said.names), count: said.offline },
        })
      : $_t("{count, plural, one {# device is} other {# devices are}} offline.", {
          values: { count: said.offline },
        }),
  );
  const troubled = $derived(
    said.troubled.length
      ? $_t("{names} {count, plural, one {has} other {have}} a problem.", {
          values: { names: list(said.troubled), count: said.attention },
        })
      : $_t(
          "{count, plural, one {# device is} other {# devices are}} online with a problem.",
          { values: { count: said.attention } },
        ),
  );
  const more = $derived.by(() => {
    if (!fleet.devices.length)
      return $_t("The map fills in as devices start to report.");
    if (said.together)
      return $_t(
        "They stopped together, so it is probably the network or the power there, not the devices.",
      );
    if (said.since)
      return $_t("Last heard {ago}.", {
        values: { ago: ago(said.since, fleet.at, $locale ?? undefined) },
      });
    if (said.offline && said.attention) return `${off} ${troubled}`;
    if (said.names.length > 1) return off;
    if (said.offline)
      return $_t("{count, plural, one {# device is} other {# devices are}} online.", {
        values: { count: said.online },
      });
    if (said.attention === 1) {
      const kind = fleet.troubles.find(({ device }) =>
        fleet.scope.some(({ id }) => String(id) === device),
      )?.kind;
      return kind ? `${$_t(TITLES[kind])}.` : "";
    }
    if (said.attention) return troubled;
    if (said.new && said.online)
      return $_t(
        "{count, plural, one {# device has} other {# devices have}} never connected.",
        { values: { count: said.new } },
      );
    if (!said.online)
      return $_t("The map comes alive with the first message.");
    return $_t("{count, plural, one {# device} other {# devices}} reporting.", {
      values: { count: said.online },
    });
  });
  const then = $derived(
    fleet.isNow
      ? ""
      : $_t("At {time}.", {
          values: { time: timeIn(zone, fleet.at, $locale ?? undefined) },
        }),
  );

  const shown = $derived(fleet.shownLayer);
  const { number, words } = $derived(
    wordsFor(
      fleet.layer ?? { unit: "", decimals: 0 },
      $preferences.units,
      $locale ?? undefined,
    ),
  );
  const gradient = $derived(
    rampOf(LOOKS[$isNight ? "night" : "day"], shown?.show === "bar")
      .map(([red, green, blue, much = 1]) => `rgb(${red} ${green} ${blue} / ${much})`)
      .join(", "),
  );
</script>

<div class="pointer-events-none" aria-live={fleet.playing ? "off" : "polite"}>
  <p
    data-headline
    class="text-[clamp(26px,2.9vw,42px)]/[1.08] font-medium tracking-[-0.03em] text-balance [overflow-wrap:anywhere]"
  >
    {title}
  </p>
  <p class="mt-2 text-muted">{then} {more}</p>
</div>
{#if fleet.layer}
  <p class="pointer-events-none mt-2 flex flex-wrap items-center gap-2 text-[13px]/[18px] text-muted">
    {#if shown && !shown.empty}
      <span>{number(shown.range[0])}</span>
      <i
        aria-hidden="true"
        class="h-1.5 w-16 rounded-full border border-hairline min-[1100px]:w-24"
        style="background:linear-gradient(90deg, {gradient})"
      ></i>
      <span
        >{$_t("{high}, estimated between devices", {
          values: {
            high: words(shown.range[1]),
          },
        })}</span
      >
    {:else if shown}
      {$_t("Nothing measured {name} here in the last 24 hours.", {
        values: { name: fleet.layer.name },
      })}
    {:else if fleet.layerFailed}
      {$_t("{name} did not load.", { values: { name: fleet.layer.name } })}
    {:else}
      {$_t("Loading {name}", { values: { name: fleet.layer.name } })}
    {/if}
  </p>
{/if}
