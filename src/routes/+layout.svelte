<script lang="ts">
  import {
    EllipsiesConnector,
    loadI18n,
    localTarget,
    siteConfig,
  } from "$lib";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { browser } from "$app/environment";
  import { PUBLIC_GA_TRACKING_ID } from "$env/static/public";
  import "../app.css";
  let { children } = $props();
  let ready = $state(false);
  const setGtag = () => {
    if (
      browser &&
      import.meta.env.MODE === "production" &&
      PUBLIC_GA_TRACKING_ID &&
      PUBLIC_GA_TRACKING_ID !== "G-XXXXXXXXXX"
    ) {
      const script1 = document.createElement("script");
      script1.async = true;
      script1.src = `https://www.googletagmanager.com/gtag/js?id=${PUBLIC_GA_TRACKING_ID}`;
      document.head.appendChild(script1);

      const script2 = document.createElement("script");
      script2.innerHTML = `
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', '${PUBLIC_GA_TRACKING_ID}');
    `;
      document.head.appendChild(script2);
    }
  };

  onMount(async () => {
    await loadI18n();
    setGtag();

    const { searchParams, origin } = new URL(window.location.href);
    const reloadTo = localTarget(searchParams.get("force-reload"), origin);
    if (reloadTo) {
      return window.location.replace(reloadTo);
    }
    ready = true;
  });

  $effect(() => {
    const data = page.data;
    if (data?.config && (!$siteConfig || $siteConfig.id === -1)) {
      siteConfig.set(data.config);
      EllipsiesConnector.start(data.config.applicationApi);
    }
  });
</script>

{#if ready}
  {@render children()}
{/if}
