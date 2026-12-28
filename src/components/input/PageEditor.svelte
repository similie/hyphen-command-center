<script lang="ts">
  import { Button, Panel, Tabs } from "$components/ui";
  import { Page } from "$layouts";
  import { type ModelTab, _t } from "$lib";
  import { createEventDispatcher, onMount } from "svelte";
  import ModelEditor from "./ModelEditor.svelte";
  let {
    title = "",
    tabs,
    cols = 1,
    sideLabels = true,
  } = $props<{
    title?: string;
    tabs: ModelTab[];
    cols?: number;
    sideLabels?: boolean;
  }>();
  let edit = $state(false);
  const dispatch = createEventDispatcher<{
    submit: { form: FormData; data: any; name: string };
  }>();
  //   export let model: any;
  //   export let schema: FormField[] = [];

  let siteName = $state("");
  const onEdit = () => {
    edit = !edit;
  };

  const onSubmit = (
    e: CustomEvent<{ form: FormData; data: any; name: string }>,
  ) => {
    e.preventDefault();
    // edit = false;
    dispatch("submit", e.detail);
  };

  const changeTab = (name: string) => {
    edit = false;
    siteName = name;
  };

  onMount(() => {
    if (!tabs.length) {
      return;
    }
    siteName = tabs[0].name;
  });
</script>

<Page title={$_t(title)}>
  {#snippet actions()}
    <Button kind={edit ? "plain" : "main"} onclick={onEdit}
      >{$_t(edit ? "Cancel" : "Edit")}</Button
    >
  {/snippet}
  {#if tabs.length > 1}
    <Tabs
      label={$_t(title)}
      tabs={tabs.map((tab: ModelTab) => ({
        label: $_t(tab.heading),
        value: tab.name,
      }))}
      bind:current={() => siteName, changeTab}
    />
  {/if}
  {#each tabs as tab}
    {#if tab.active && siteName === tab.name}
      <Panel title={$_t(tab.heading)}>
        <ModelEditor
          on:submit={onSubmit}
          bind:model={tab.model}
          schema={tab.schema}
          {cols}
          tabbed={true}
          {sideLabels}
          name={tab.name}
          bind:edit
        />
      </Panel>
    {/if}
  {/each}
</Page>
