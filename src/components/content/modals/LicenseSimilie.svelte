<script lang="ts">
  import { Dialog } from "$components/ui";
  import { _t } from "$lib";
  let { open = $bindable(false) }: { open?: boolean } = $props();
</script>

<Dialog bind:open title={$_t("License")}>
  <div class="grid gap-4">
    <p>
      {$_t(
        "Hyphen Command Center is free software under the GNU GPL, version 3. You may use it, change it and pass it on under the same license.",
      )}
    </p>
    <p>
      <a
        class="link"
        href="https://www.gnu.org/licenses/gpl-3.0.html"
        target="_blank"
        rel="noopener">{$_t("Read the license")}</a
      >
    </p>
    <p>
      {$_t(
        "Similie also licenses it for other uses, with your own name and logo. Write to",
      )}
      <a class="link" href="mailto:info@similie.org">info@similie.org</a>.
    </p>
  </div>
</Dialog>
