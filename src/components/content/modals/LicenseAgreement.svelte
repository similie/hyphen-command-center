<script lang="ts">
  import { Dialog } from "$components/ui";
  import { _t, type LicenseAgreementModel } from "$lib";
  import { MarkdownContentRender } from "../markdown";
  /** What the people who run this install wrote about using it. */
  let {
    open = $bindable(false),
    licenseAgreement,
  }: { open?: boolean; licenseAgreement: LicenseAgreementModel } = $props();
</script>

<Dialog bind:open wide title={$_t("Usage agreement")}>
  <MarkdownContentRender content={licenseAgreement.content} />
</Dialog>
