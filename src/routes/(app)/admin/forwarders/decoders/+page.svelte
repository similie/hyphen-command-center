<script lang="ts">
  import RecordList from "$components/fleet/RecordList.svelte";
  import { Button } from "$components/ui";
  import { _t, DecoderModel, UserRoles } from "$lib";
  const load = async () => ({
    records: await new DecoderModel().find().sort({ name: "ASC" }).fetch(),
  });
</script>

<RecordList
  title={$_t("Decoders")}
  lead={$_t(
    "How a message from a device becomes values. A decoder is code that runs on the server, so only an admin can change one.",
  )}
  create={{
    label: $_t("Create a decoder"),
    href: "/admin/forwarders/decoders/new",
  }}
  role={UserRoles.ADMIN}
  {load}
  empty={{
    title: $_t("There are no decoders yet"),
    text: $_t("Without one, a forwarder can't read what a device sends."),
  }}
>
  {#snippet row(one)}
    <li class="item">
      <div class="min-w-0">
        <h3>
          <a class="link" href="/admin/forwarders/decoders/{one.id}"
            >{one.name}</a
          >
        </h3>
        <p class="text-[13px]/5 text-muted">
          {one.description || $_t("No description")}
        </p>
      </div>
      <Button href="/admin/forwarders/decoders/{one.id}"
        >{$_t("Open")}<span class="sr-only">&nbsp;{one.name}</span></Button
      >
    </li>
  {/snippet}
</RecordList>
