<script lang="ts">
  import { Button, Panel } from "$components/ui";
  import { _t, clock } from "$lib";
  import { uptime, versionOf } from "$lib/messages";
  import { openDevice } from "$lib/open-device.svelte";
  import { ago } from "$lib/time-zones";
  import { onMount } from "svelte";
  import { locale } from "svelte-i18n";
  import Facts, { type Fact } from "./Facts.svelte";
  /** How the device itself is doing, from its last heartbeat. */
  const open = openDevice();
  let state = $state<"loading" | "failed" | "ready">("loading");
  const load = () => {
    state = "loading";
    return open.loadHeartbeat().then(
      () => (state = "ready"),
      (error) => {
        console.error("Error reading the heartbeat:", error);
        state = "failed";
      },
    );
  };
  onMount(() => {
    load();
  });

  const beat = $derived(open.heartbeat);
  const cellular = $derived(!!beat?.cell && !!Object.keys(beat.cell).length);
  /** Left out when the device didn't send it. */
  const facts = $derived.by(() => {
    if (!beat) return [];
    const { pow, network, cell, sys } = beat;
    const found: Fact[] = [];
    const words = (label: string, value: unknown) => {
      if (value !== undefined && value !== null && value !== "")
        found.push({ label, value: String(value) });
    };
    const number = (label: string, value: unknown, unit: string, digits = 0) => {
      if (value === undefined || value === null || value === "") return;
      if (!Number.isFinite(Number(value))) return;
      const text = new Intl.NumberFormat($locale ?? undefined, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(Number(value));
      words(label, unit === "%" ? `${text}%` : unit ? `${text} ${unit}` : text);
    };
    number($_t("Battery"), pow?.bat, "%");
    number($_t("Cell voltage"), pow?.v_cel, "V", 2);
    number($_t("Solar"), pow?.solar_v, "V", 1);
    number($_t("Current"), pow?.current, "mA");
    if (cellular) {
      number($_t("Signal quality"), cell?.sig_q, "");
      number($_t("Modem temperature"), cell?.temp, "°C");
      words($_t("Operator"), cell?.op);
      words($_t("APN"), sys?.apn);
      words($_t("Modem"), cell?.modem);
      words($_t("IMEI"), cell?.IMEI);
      words($_t("CCID"), cell?.ccid);
      words($_t("IP address"), cell?.l_ip);
    } else {
      number($_t("WiFi signal"), network?.rssi, "dBm");
      words($_t("WiFi network"), network?.ssid);
      words($_t("IP address"), network?.l_ip);
      words($_t("Gateway"), network?.g_ip);
    }
    number(
      $_t("Free memory"),
      sys?.free === undefined ? undefined : sys.free / 1000,
      "KB",
    );
    if (sys?.up)
      words($_t("Uptime"), uptime(String(sys.up), $locale ?? undefined));
    words($_t("Firmware"), versionOf(open.registration, beat));
    if (open.device.lastTouched)
      words(
        $_t("Last heard"),
        ago(open.device.lastTouched, $clock, $locale ?? undefined),
      );
    return found;
  });
</script>

<Panel title={$_t("Vitals")}>
  {#snippet aside()}
    {#if beat}
      <span class="text-[13px]/5 text-muted"
        >{cellular
          ? $_t("Cellular")
          : beat.network && Object.keys(beat.network).length
            ? $_t("WiFi")
            : ""}</span
      >
    {/if}
  {/snippet}
  {#if facts.length}
    <Facts {facts} />
    <p class="mt-4 text-[13px]/5 text-muted">
      {$_t("From the heartbeat of {when}", {
        values: {
          when: ago(
            beat!.createdAt as unknown as string,
            $clock,
            $locale ?? undefined,
          ),
        },
      })}
    </p>
  {:else if state === "failed"}
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted">
      {$_t("The heartbeat did not load.")}
      <Button onclick={load}>{$_t("Try again")}</Button>
    </div>
  {:else}
    <p class="text-muted" role="status">
      {state === "loading" ? $_t("Loading") : $_t("No heartbeat yet.")}
    </p>
  {/if}
</Panel>
