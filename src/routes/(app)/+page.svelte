<script lang="ts">
  import { DeviceFleetMap, DeviceIndexPage } from "$components";
  import { Panel } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import { _t } from "$lib";
</script>

<Page title={$_t("Fleet")}>
  <Columns>
    {#snippet main()}
      <Panel flush class="overflow-hidden">
        <div class="h-[min(680px,70vh)] min-h-80"><DeviceFleetMap /></div>
      </Panel>
    {/snippet}
    {#snippet side()}<DeviceIndexPage />{/snippet}
  </Columns>
</Page>
