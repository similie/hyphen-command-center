<script lang="ts">
  import EditorPage from "$components/fleet/EditorPage.svelte";
  import { Button, Field, Panel } from "$components/ui";
  import {
    _t,
    decodeBufferJson,
    DecoderModel,
    DeviceStream,
    siteUser,
    t,
    UserRoles,
    type IDecoder,
    type IDevice,
    type IForwarderTemplate,
  } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  /** Code that makes values of a message, and a place to try it. */
  let {
    decoder,
    templates,
    devices,
    again,
  }: {
    decoder?: IDecoder;
    /** Those that use it. */
    templates: IForwarderTemplate[];
    /** Devices with a message to try it on. */
    devices: IDevice[];
    again: () => Promise<void>;
  } = $props();
  const START = "return JSON.parse(payload.toString());";
  const admin = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.ADMIN,
  );
  let name = $state(decoder?.name ?? "");
  let description = $state(decoder?.description ?? "");
  let codec = $state(decoder?.codec ?? START);
  let topic = $state("");
  let payload = $state("");
  let result = $state("");
  let problem = $state("");
  let busy = $state(false);

  const take = async (id: string) => {
    const device = devices.find((one) => one.id === id);
    if (!device) return;
    problem = "";
    try {
      const [last] = await new DeviceStream()
        .find({ device: device.identity } as any)
        .sort({ createdAt: "DESC" })
        .limit(1)
        .fetch();
      topic = last?.topic ?? "";
      payload = last ? decodeBufferJson(last.payload as any) : "";
    } catch (error) {
      console.error("Error reading a message:", error);
      problem = t("The message did not load. Try again in a moment.");
    }
  };
  const run = async () => {
    busy = true;
    problem = "";
    result = "";
    try {
      const { results } = await new DecoderModel().testDecoder({
        topic,
        message: payload,
        payload,
        decoder: { name, codec },
      });
      if (results === undefined || results === null)
        problem = t("It ran, but gave nothing back. It needs a \"return\".");
      else result = JSON.stringify(results, null, 2);
    } catch (error) {
      console.error("Error trying a decoder:", error);
      problem = whyNot(error, t("The code stopped with an error."));
    }
    busy = false;
  };
  const values = (): Partial<IDecoder> => ({
    name: name.trim(),
    description: description.trim(),
    codec,
  });
</script>

<EditorPage
  api={new DecoderModel()}
  record={decoder}
  role={UserRoles.ADMIN}
  title={$_t("Create a decoder")}
  about={$_t(
    "This code runs on the server for every message that is forwarded with it. Only an admin can change it.",
  )}
  back={{ href: "/admin/forwarders/decoders", label: $_t("Decoders") }}
  {values}
  {again}
  deleting={templates.length
    ? undefined
    : $_t("No template uses it, so nothing that is forwarded changes.")}
>
  {#snippet main()}
    <Panel title={$_t("What it is")}>
      <div class="grid gap-5">
        <Field label={$_t("Name")} hint={$_t("No two decoders have the same name.")}>
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control"
              required
              maxlength="100"
              bind:value={name}
            />
          {/snippet}
        </Field>
        <Field label={$_t("What it does")}>
          {#snippet children(attributes)}
            <textarea
              {...attributes}
              class="control"
              rows="2"
              bind:value={description}
            ></textarea>
          {/snippet}
        </Field>
        <Field
          label={$_t("Code, in JavaScript")}
          hint={$_t(
            "\"payload\" is the message, or what an earlier decoder made of it. \"context\" has the topic and the device. JSON, Buffer, atob, crypto and msgpackr can be used. Give the values back with \"return\".",
          )}
        >
          {#snippet children(attributes)}
            <textarea
              {...attributes}
              class="control font-mono"
              rows="16"
              required
              autocapitalize="off"
              spellcheck="false"
              bind:value={codec}
            ></textarea>
          {/snippet}
        </Field>
      </div>
    </Panel>
  {/snippet}
  {#snippet side()}
    {#if admin}
      <Panel title={$_t("Try it")}>
        <div class="grid gap-4">
          {#if devices.length}
            <select
              class="control"
              aria-label={$_t("Use the last message of a device")}
              value=""
              onchange={(event) => take(event.currentTarget.value)}
            >
              <option value="">{$_t("Use the last message of a device")}</option>
              {#each devices as one (one.id)}
                <option value={one.id}>{one.name}</option>
              {/each}
            </select>
          {/if}
          <Field label={$_t("Topic")}>
            {#snippet children(attributes)}
              <input
                {...attributes}
                class="control font-mono"
                autocapitalize="off"
                spellcheck="false"
                bind:value={topic}
              />
            {/snippet}
          </Field>
          <Field label={$_t("Message")}>
            {#snippet children(attributes)}
              <textarea
                {...attributes}
                class="control font-mono"
                rows="5"
                autocapitalize="off"
                spellcheck="false"
                bind:value={payload}
              ></textarea>
            {/snippet}
          </Field>
          <div>
            <Button {busy} disabled={!topic || !payload || !codec} onclick={run}
              >{$_t("Run the code")}</Button
            >
          </div>
          {#if problem}
            <p class="text-[13px]/5 text-offline" role="alert">{problem}</p>
          {:else if result}
            <pre
              class="max-h-[360px] overflow-auto text-[13px]/5 break-words whitespace-pre-wrap"
              data-scroll
              role="status">{result}</pre>
          {/if}
        </div>
      </Panel>
    {/if}
    <Panel title={$_t("Used by")}>
      {#if templates.length}
        <ul class="grid gap-1.5">
          {#each templates as one (one.id)}
            <li>
              <a class="link" href="/admin/forwarders/templates/{one.id}"
                >{one.name}</a
              >
            </li>
          {/each}
        </ul>
      {:else}
        <p class="text-muted">{$_t("No template uses it")}</p>
      {/if}
    </Panel>
  {/snippet}
</EditorPage>
