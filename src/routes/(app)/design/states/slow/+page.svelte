<script lang="ts">
  import { DataTable, Panel } from "$components/ui";
  import { Page } from "$layouts";
</script>

<Page title="Devices" back={{ href: "/design/states", label: "States" }}>
  <Panel flush>
    <DataTable
      caption="Devices"
      columns={["Name", "Status", "Identity", "Last heard"]}
      loading="Loading devices"
      retry={() => {}}>{""}</DataTable
    >
  </Panel>
</Page>
