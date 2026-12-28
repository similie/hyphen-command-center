<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Choices, Panel } from "$components/ui";
  import { _t, prefer, preferences, t } from "$lib";
  import type { Preferences, Theme, Times, Units } from "$lib/preferences";
  import { isNight } from "$lib/theme";
  import { ownTimeZone } from "$lib/time-zones";
  /** Colours, times and units. Each is kept as soon as it is chosen. */
  const choose = (chosen: Partial<Preferences>) =>
    prefer(chosen).catch((error) => {
      console.error("Error keeping a preference:", error);
      Toast.error(t("That was not saved. Try again in a moment."));
    });

  const themes = $derived<{ value: Theme; label: string }[]>([
    { value: "dark", label: $_t("Night") },
    { value: "light", label: $_t("Day") },
  ]);
  const times = $derived<{ value: Times; label: string; about: string }[]>([
    {
      value: "site",
      label: $_t("Local to the site"),
      about: $_t("The time where the device is"),
    },
    {
      value: "mine",
      label: $_t("My time"),
      about: ownTimeZone().replaceAll("_", " "),
    },
    { value: "utc", label: $_t("UTC"), about: $_t("The same everywhere") },
  ]);
  const units = $derived<{ value: Units; label: string; about: string }[]>([
    {
      value: "set",
      label: $_t("As set up"),
      about: $_t("The unit each highlight has"),
    },
    { value: "metric", label: $_t("Metric"), about: "°C, mm, km/h" },
    { value: "us", label: $_t("US"), about: "°F, in, mph" },
  ]);
</script>

<Panel title={$_t("How you see things")}>
  <div class="grid gap-6">
    <Choices
      inRow
      legend={$_t("Colours")}
      choices={themes}
      value={$isNight ? "dark" : "light"}
      onchange={(theme) => choose({ theme })}
    />
    <div class="grid gap-2">
      <Choices
        inRow
        legend={$_t("Times")}
        choices={times}
        value={$preferences.times ?? "site"}
        onchange={(value) => choose({ times: value })}
      />
      <p class="text-[13px]/5 text-muted">
        {$_t(
          "Pages with devices in several places can't use one site's time, so they use yours.",
        )}
      </p>
    </div>
    <div class="grid gap-2">
      <Choices
        inRow
        legend={$_t("Units")}
        choices={units}
        value={$preferences.units ?? "set"}
        onchange={(value) => choose({ units: value })}
      />
      <p class="text-[13px]/5 text-muted">
        {$_t(
          "A unit Hyphen doesn't know stays as it is. What is stored and forwarded never changes.",
        )}
      </p>
    </div>
  </div>
</Panel>
