<script lang="ts">
  import { Button, Message } from "../ui";
  import { _t } from "$lib/i18n";
  import { ago } from "$lib/time-zones";
  import { PAIR_SECONDS, type FieldVisit } from "../visit.svelte";
  let { visit }: { visit: FieldVisit } = $props();
  const device = $derived(visit.device!);
  const last = $derived(
    visit.kit?.bag.visits.find((one) => one.device === device.device.id),
  );
  const left = $derived(
    visit.connecting
      ? Math.max(0, Math.ceil((visit.until - visit.now) / 1000))
      : PAIR_SECONDS,
  );
  let copied = $state(false);
  const copy = async () => {
    await navigator.clipboard?.writeText(visit.code).catch(() => {});
    copied = true;
    setTimeout(() => (copied = false), 2000);
  };
</script>

<p>
  <Button kind="text" class="big" onclick={() => visit.back()}>{$_t("Back")}</Button>
</p>
{#if visit.knows}
  <h1 tabindex="-1" class="outline-none!">
    {$_t("Connecting to {name}", { values: { name: device.device.name } })}
  </h1>
  <p class="text-muted">{$_t("It knows this phone, so there is no code to type.")}</p>
{:else}
  {@render withCode()}
{/if}
{#if last}
  <section class="grid gap-1 border-t border-hairline pt-4">
    <h2 class="text-base">{$_t("The last visit")}</h2>
    <p class="text-[15px] text-muted">
      {ago(last.endedAt, visit.now)}, {last.personName}
    </p>
    {#if last.note}<p class="break-words whitespace-pre-line">{last.note}</p>{/if}
  </section>
{/if}

{#snippet withCode()}
<h1 tabindex="-1" class="outline-none!">{$_t("Type this code when your phone asks")}</h1>
{#if visit.pairProblem}
  <Message kind="warning" title={visit.pairProblem}>
    {visit.code
      ? $_t("There is a new code now.")
      : $_t("Waiting for a new code. If none comes, hold the button on the device again.")}
  </Message>
{/if}
{#if visit.code}
  <p
    class="py-4 font-mono text-[clamp(44px,15vw,60px)] leading-none font-medium whitespace-nowrap"
    aria-label={$_t("Pairing code {code}", {
      values: { code: visit.code.split("").join(" ") },
    })}
  >
    {visit.code.slice(0, 3)}
    {visit.code.slice(3)}
  </p>
{/if}
<p class="text-muted">
  {$_t("For {name}. It works once, within {seconds} seconds after you connect.", {
    values: { name: device.device.name, seconds: left },
  })}
</p>
<Button class="big" disabled={!visit.code} onclick={copy}
  >{copied ? $_t("Copied") : $_t("Copy the code")}</Button
>
<Button
  kind="main"
  class="big"
  busy={visit.connecting}
  disabled={!visit.code}
  onclick={() => visit.connect()}
  >{visit.connecting ? $_t("Connecting") : $_t("Connect")}</Button
>
<p class="text-[15px] text-muted">
  {$_t(
    "After three wrong codes the device turns Bluetooth off. Hold its button to start again.",
  )}
</p>
{/snippet}
