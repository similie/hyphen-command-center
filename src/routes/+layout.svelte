<script lang="ts">
  import "../app.css";
  // A public page is for a phone with a slow connection, so what the app needs is in Start.
  let { children } = $props();
</script>

{@render children()}
