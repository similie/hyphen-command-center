<script lang="ts">
  import { Page } from "$layouts";
  import { _t } from "$lib";
  import type { Snippet } from "svelte";
  let { children } = $props<{ children: Snippet }>();
</script>

<Page title={$_t("About Similie")}>
  {@render children()}
</Page>
