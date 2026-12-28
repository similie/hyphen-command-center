<script lang="ts">
  import RecordList from "$components/fleet/RecordList.svelte";
  import { Button } from "$components/ui";
  import { _t, ForwardersModel, ForwarderTemplatesModel } from "$lib";
  import { targetAddress, targetName, tidyTarget } from "$lib/forwarders";
  const load = async () => {
    const [records, forwarders] = await Promise.all([
      new ForwarderTemplatesModel().find().sort({ name: "ASC" }).fetch(),
      new ForwardersModel().find().fetch(),
    ]);
    return { records, forwarders };
  };
</script>

<RecordList
  title={$_t("Templates")}
  lead={$_t(
    "Where a forwarder sends to, how the message is changed on its way, and what has to be known for it.",
  )}
  create={{
    label: $_t("Create a template"),
    href: "/admin/forwarders/templates/new",
  }}
  {load}
  empty={{
    title: $_t("There are no templates yet"),
    text: $_t("Every forwarder starts from one. Create it once for each system."),
  }}
>
  {#snippet row(template, { forwarders })}
    <li class="item">
      <div class="min-w-0 {template.enabled ? '' : 'opacity-65'}">
        <h3>
          <a class="link" href="/admin/forwarders/templates/{template.id}"
            >{template.name}</a
          >
        </h3>
        {#if template.description}
          <p class="text-[13px]/5 text-muted">{template.description}</p>
        {/if}
        {#each template.targets.map(tidyTarget) as target, i (i)}
          <p class="mt-1.5 text-[13px]/5 text-muted">
            {targetName(target)}
            <code class="break-all">{targetAddress(target)}</code>
          </p>
        {/each}
        <p class="mt-1.5 text-[13px]/5 text-muted">
          {$_t(
            "{count, plural, =0 {No forwarder uses it} one {# forwarder uses it} other {# forwarders use it}}",
            {
              values: {
                count: forwarders.filter((one) => one.template === template.id)
                  .length,
              },
            },
          )}{template.enabled ? "" : `, ${$_t("not offered for new ones")}`}
        </p>
      </div>
      <Button href="/admin/forwarders/templates/{template.id}"
        >{$_t("Configure")}<span class="sr-only">&nbsp;{template.name}</span
        ></Button
      >
    </li>
  {/snippet}
</RecordList>
