<script lang="ts">
  import { navigating } from "$app/state";
  import { Toast } from "$components/toasts";
  import { Button, Strip } from "$components/ui";
  import {
    _t,
    checkConnection,
    clock,
    fleetQuiet,
    outage,
    preferences,
    returned,
    sessionEnded,
    t,
  } from "$lib";
  import { timeIn, zoneFor } from "$lib/time-zones";
  import { untrack } from "svelte";
  import { locale } from "svelte-i18n";
  /** What is true of the whole app right now, most important first. */

  const SLOW_AFTER = 10_000;
  const HIDDEN = "quiet-strip-hidden";
  const MINUTE = 60_000;

  let trying = $state(false);
  const tryNow = async () => {
    trying = true;
    await checkConnection();
    trying = false;
  };
  const time = (at: number) =>
    timeIn(zoneFor(undefined, $preferences.times), at, $locale ?? undefined);

  let times = $returned;
  $effect(() => {
    if ($returned === times) return;
    times = $returned;
    untrack(() => Toast.success(t("Connected again"), 4000));
  });

  // A page can take a while to open on a bad connection, and shows nothing.
  let slow = $state(false);
  $effect(() => {
    if (!navigating.to) return;
    const timer = setTimeout(() => (slow = true), SLOW_AFTER);
    return () => {
      clearTimeout(timer);
      slow = false;
    };
  });

  // Hidden for this silence. A next one shows again.
  const wasHidden = () => {
    try {
      return Number(localStorage.getItem(HIDDEN));
    } catch {
      return 0;
    }
  };
  let hidden = $state(wasHidden());
  const hide = () => {
    hidden = $fleetQuiet ?? 0;
    try {
      localStorage.setItem(HIDDEN, String(hidden));
    } catch {
      // Private windows may refuse; it then shows again on the next visit.
    }
  };
  const quiet = $derived.by(() => {
    if (!$fleetQuiet || hidden === $fleetQuiet) return "";
    const minutes = Math.floor(($clock - $fleetQuiet) / MINUTE);
    const hours = Math.floor(minutes / 60);
    if (minutes < 120)
      return $_t(
        "No messages from any device for {count, plural, one {# minute} other {# minutes}}.",
        { values: { count: Math.max(1, minutes) } },
      );
    return hours < 48
      ? $_t("No messages from any device for {count} hours.", {
          values: { count: hours },
        })
      : $_t("No messages from any device for {count} days.", {
          values: { count: Math.floor(hours / 24) },
        });
  });
</script>

{#if $outage}
  <Strip warning>
    <b class="font-medium"
      >{$outage.offline
        ? $_t("No internet.")
        : $_t("Command Center does not answer.")}</b
    >
    {$_t("Showing data from {time}.", {
      values: { time: time($outage.since) },
    })}
    {$outage.offline ? $_t("Your devices keep recording.") : ""}
    <!-- Not read out every second. -->
    <span aria-hidden="true">
      {trying || $outage.retryIn <= 0
        ? $_t("Trying now.")
        : $_t("Trying again in {seconds} s.", {
            values: { seconds: $outage.retryIn },
          })}
    </span>
    {#snippet actions()}
      <Button busy={trying} onclick={tryNow}>{$_t("Try now")}</Button>
    {/snippet}
  </Strip>
{:else if $sessionEnded}
  <Strip warning>
    <b class="font-medium">{$_t("Your session ended.")}</b>
    {$_t("Sign in again to save or load anything.")}
    {#snippet actions()}
      <Button onclick={() => sessionEnded.update((n) => n + 1)}
        >{$_t("Sign in")}</Button
      >
    {/snippet}
  </Strip>
{:else if slow}
  <Strip>
    {$_t("This is taking longer than usual. Your connection may be slow.")}
  </Strip>
{:else if quiet}
  <Strip warning>
    <b class="font-medium">{quiet}</b>
    {$_t(
      "When they all stop together it is usually the message broker, not the devices.",
    )}
    {#snippet actions()}
      <Button href="/about">{$_t("Check the system")}</Button>
      <Button onclick={hide}>{$_t("Hide")}</Button>
    {/snippet}
  </Strip>
{/if}
