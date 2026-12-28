<script lang="ts">
  import { _t } from "$lib";
  let { pretty = $bindable(true) } = $props<{ pretty: boolean }>();
  const look =
    "min-h-11 border border-hairline px-3.5 text-sm font-medium aria-pressed:border-border-strong aria-pressed:bg-tint aria-pressed:text-ink text-muted hover:text-ink";
</script>

<div class="inline-flex" role="group" aria-label={$_t("How to show messages")}>
  <button
    type="button"
    aria-pressed={pretty}
    class="{look} rounded-l-lg"
    onclick={() => (pretty = true)}>{$_t("Pretty")}</button
  >
  <button
    type="button"
    aria-pressed={!pretty}
    class="{look} -ml-px rounded-r-lg"
    onclick={() => (pretty = false)}>{$_t("Raw")}</button
  >
</div>
