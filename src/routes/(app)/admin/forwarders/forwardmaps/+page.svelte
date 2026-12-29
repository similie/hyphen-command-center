<script lang="ts">
  import RecordList from "$components/fleet/RecordList.svelte";
  import { Button } from "$components/ui";
  import { _t, ForwardMapModel } from "$lib";
  const load = async () => ({
    records: await new ForwardMapModel().find().sort({ name: "ASC" }).fetch(),
  });
  const MOST = 6;
</script>

<RecordList
  title={$_t("Forward maps")}
  lead={$_t("How the values of a device are named in another system.")}
  create={{
    label: $_t("Create a forward map"),
    href: "/admin/forwarders/forwardmaps/new",
  }}
  {load}
  empty={{
    title: $_t("There are no forward maps yet"),
    text: $_t("Without one, values are sent on with the names the device uses."),
  }}
>
  {#snippet row(map)}
    {@const pairs = Object.entries(map.values ?? {})}
    <li class="item">
      <div class="min-w-0">
        <h2>
          <a class="link" href="/admin/forwarders/forwardmaps/{map.id}"
            >{map.name}</a
          >
        </h2>
        {#if map.description}
          <p class="text-[13px]/5 text-muted">{map.description}</p>
        {/if}
        <p class="mt-1.5 flex flex-wrap gap-x-[18px] gap-y-1 text-[13px]/5">
          {#each pairs.slice(0, MOST) as [from, to] (from)}
            <span class="text-muted"
              ><code class="text-ink">{from}</code>
              {$_t("becomes")}
              <code class="text-ink">{to}</code></span
            >
          {/each}
          {#if pairs.length > MOST}
            <span class="text-muted"
              >{$_t("and {count} more", {
                values: { count: pairs.length - MOST },
              })}</span
            >
          {/if}
        </p>
      </div>
      <Button href="/admin/forwarders/forwardmaps/{map.id}"
        >{$_t("Configure")}<span class="sr-only">&nbsp;{map.name}</span></Button
      >
    </li>
  {/snippet}
</RecordList>
