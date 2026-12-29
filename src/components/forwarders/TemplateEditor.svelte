<script lang="ts">
  import EditorPage from "$components/fleet/EditorPage.svelte";
  import Several from "$components/fleet/Several.svelte";
  import Picture from "$components/you/Picture.svelte";
  import { Button, Field, Message, Panel, Switch } from "$components/ui";
  import {
    _t,
    ForwarderTargetKind,
    ForwarderTemplatesModel,
    type ForwarderTargetTemplates,
    UserRoles,
    type IDecoder,
    type IForwarders,
    type IForwarderTemplate,
    type IForwardMap,
    type ParameterToForwardDetails,
  } from "$lib";
  import { targetName, tidyTarget } from "$lib/forwarders";
  import { twiceIn } from "$lib/profiles";
  import TargetValues from "./TargetValues.svelte";
  /** Where to send to, and what happens to a message before. */
  let {
    template,
    maps,
    decoders,
    forwarders,
    again,
  }: {
    template?: IForwarderTemplate;
    maps: IForwardMap[];
    decoders: IDecoder[];
    /** Those made from it. */
    forwarders: IForwarders[];
    again: () => Promise<void>;
  } = $props();

  type Draft = {
    kind: ForwarderTargetKind;
    method: string;
    address: string;
    headers: ParameterToForwardDetails[];
    body: ParameterToForwardDetails[];
    /** What this form doesn't know stays as it is. */
    rest: Record<string, unknown>;
  };
  const toDraft = (saved: ForwarderTargetTemplates): Draft => {
    const {
      kind,
      method = "POST",
      urlTemplate,
      topicTemplate,
      headers = [],
      bodyTemplate = [],
      payloadTemplate = [],
      ...rest
    } = tidyTarget(saved) as any;
    const isMqtt = kind === ForwarderTargetKind.MQTT;
    const copy = (rows: ParameterToForwardDetails[]) =>
      rows.map((row) => ({ ...row }));
    return {
      kind,
      method,
      address: (isMqtt ? topicTemplate : urlTemplate) ?? "",
      headers: copy(headers),
      body: copy(isMqtt ? payloadTemplate : bodyTemplate),
      rest,
    };
  };
  const tidy = (rows: ParameterToForwardDetails[]) =>
    rows.map((row) => ({
      ...row,
      key: row.key.trim(),
      value: row.derived ? "" : (row.value ?? ""),
    }));
  const toTarget = ({ kind, method, address, headers, body, rest }: Draft) =>
    (kind === ForwarderTargetKind.MQTT
      ? { ...rest, kind, topicTemplate: address.trim(), payloadTemplate: tidy(body) }
      : {
          ...rest,
          kind,
          method,
          urlTemplate: address.trim(),
          headers: tidy(headers),
          bodyTemplate: tidy(body),
        }) as ForwarderTargetTemplates;

  let name = $state(template?.name ?? "");
  let description = $state(template?.description ?? "");
  let enabled = $state(template?.enabled ?? true);
  let condition = $state(template?.condition ?? "");
  let decoderIds = $state(((template?.decoderIds ?? []) as string[]).filter(Boolean));
  let mapIds = $state(((template?.mapIds ?? []) as string[]).filter(Boolean));
  let transformerIds = $state(
    ((template?.transformerIds ?? []) as string[]).filter(Boolean),
  );
  let maxAttempts = $state(template?.retryPolicy?.maxAttempts ?? 3);
  let wait = $state((template?.retryPolicy?.backoffMs ?? 60_000) / 1000);
  let avatar = $state<any>(template?.avatar ?? undefined);
  let targets = $state<Draft[]>((template?.targets ?? []).map(toDraft));

  const isMqtt = ({ kind }: Draft) => kind === ForwarderTargetKind.MQTT;
  const blocked = $derived(
    !targets.length ||
      targets.some((one) => twiceIn(one.headers).length || twiceIn(one.body).length),
  );
  const add = (kind: ForwarderTargetKind) =>
    targets.push({
      kind,
      method: "POST",
      address: "",
      headers: [],
      body: [],
      rest: {},
    });

  const values = (): Partial<IForwarderTemplate> => ({
    name: name.trim(),
    description: description.trim(),
    enabled,
    condition: condition.trim(),
    decoderIds: $state.snapshot(decoderIds) as any,
    mapIds: $state.snapshot(mapIds) as any,
    transformerIds: $state.snapshot(transformerIds) as any,
    retryPolicy: { maxAttempts, backoffMs: Math.round(wait * 1000) },
    targets: ($state.snapshot(targets) as Draft[]).map(toTarget),
    avatar: (avatar || null) as any,
  });
</script>

<EditorPage
  api={new ForwarderTemplatesModel()}
  record={template}
  title={$_t("Create a template")}
  about={$_t(
    "A forwarder is made from it. Then only its own values are left to fill in, such as a key.",
  )}
  back={{ href: "/admin/forwarders/templates", label: $_t("Templates") }}
  {values}
  {again}
  {blocked}
  deleting={forwarders.length ? undefined : $_t("No forwarder uses it.")}
>
  {#snippet main()}
    <Panel title={$_t("What it is")}>
      <div class="grid gap-5">
        <Field label={$_t("Name")}>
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
        <Field label={$_t("Description")}>
          {#snippet children(attributes)}
            <textarea
              {...attributes}
              class="control"
              rows="2"
              bind:value={description}
            ></textarea>
          {/snippet}
        </Field>
        <Switch
          label={$_t("Offer it for new forwarders")}
          hint={$_t("Forwarders that use it already keep running either way.")}
          bind:checked={enabled}
        />
      </div>
    </Panel>

    <Panel title={$_t("Where it sends to")} flush>
      {#if forwarders.length}
        <div class="border-b border-hairline p-3.5">
          <Message kind="warning" title={$_t("Forwarders keep a copy of this")}>
            {$_t(
              "{count, plural, one {# forwarder uses} other {# forwarders use}} this template. A new address or value here reaches them when each one is opened and saved. The steps next to it change right away.",
              { values: { count: forwarders.length } },
            )}
          </Message>
        </div>
      {/if}
      {#if targets.length}
        <ul class="divide-y divide-hairline">
          {#each targets as target, i (i)}
            <li class="grid gap-5 px-3.5 py-4">
              <div class="flex items-center justify-between gap-3">
                <h3>{i + 1}. {targetName(toTarget(target))}</h3>
                <Button kind="text" onclick={() => targets.splice(i, 1)}
                  >{$_t("Remove")}<span class="sr-only">&nbsp;{i + 1}</span
                  ></Button
                >
              </div>
              <div
                class="grid items-start gap-5 {isMqtt(target)
                  ? ''
                  : 'min-[620px]:grid-cols-[120px_minmax(0,1fr)]'}"
              >
                {#if !isMqtt(target)}
                  <Field label={$_t("Method")}>
                    {#snippet children(attributes)}
                      <select
                        {...attributes}
                        class="control"
                        bind:value={target.method}
                      >
                        {#each ["POST", "PUT", "PATCH", "DELETE"] as one (one)}
                          <option value={one}>{one}</option>
                        {/each}
                        {#if target.method === "GET"}
                          <option value="GET">GET</option>
                        {/if}
                      </select>
                    {/snippet}
                  </Field>
                {/if}
                <Field
                  label={isMqtt(target) ? $_t("Topic") : $_t("Address")}
                  hint={$_t("{example} becomes the identity of the device.", {
                    values: { example: "{device.identity}" },
                  })}
                >
                  {#snippet children(attributes)}
                    <input
                      {...attributes}
                      class="control font-mono"
                      required
                      autocapitalize="off"
                      spellcheck="false"
                      placeholder={isMqtt(target)
                        ? "levels/{device.identity}"
                        : "https://"}
                      bind:value={target.address}
                    />
                  {/snippet}
                </Field>
              </div>
              {#if !isMqtt(target)}
                <TargetValues
                  bind:rows={target.headers}
                  title={$_t("Headers")}
                  add={$_t("Add a header")}
                />
              {/if}
              <TargetValues
                bind:rows={target.body}
                title={$_t("Added to the message")}
                add={$_t("Add a value")}
              />
            </li>
          {/each}
        </ul>
      {:else}
        <p class="px-3.5 py-4 text-muted">
          {$_t("It needs at least one address or topic.")}
        </p>
      {/if}
      <div class="flex flex-wrap gap-2.5 border-t border-hairline p-3.5">
        <Button onclick={() => add(ForwarderTargetKind.HTTP)}
          >{$_t("Add a web address")}</Button
        >
        <Button onclick={() => add(ForwarderTargetKind.MQTT)}
          >{$_t("Add an MQTT topic")}</Button
        >
      </div>
      {#if targets.length > 1}
        <p class="border-t border-hairline p-3.5 text-[13px]/5 text-muted">
          {$_t(
            "They are sent one after the other. What a web address answers is what the next one gets.",
          )}
        </p>
      {/if}
    </Panel>
  {/snippet}
  {#snippet side()}
    <Panel title={$_t("1. Read the message")}>
      <Several
        bind:picked={decoderIds}
        all={decoders}
        href="/admin/forwarders/decoders"
        label={$_t("Add a decoder")}
        none={$_t(
          "Without a decoder the message isn't read. Then only the values added to it are sent.",
        )}
        order={$_t("From top to bottom. Each one gets what the one above it made.")}
      />
    </Panel>
    <Panel title={$_t("2. Only some messages")}>
      <Field
        label={$_t("Condition")}
        hint={$_t(
          "Empty sends every message. \"payload\" is what the decoder made of it.",
        )}
      >
        {#snippet children(attributes)}
          <textarea
            {...attributes}
            class="control font-mono"
            rows="2"
            autocapitalize="off"
            spellcheck="false"
            placeholder="payload.t > 30"
            bind:value={condition}
          ></textarea>
        {/snippet}
      </Field>
    </Panel>
    <Panel title={$_t("3. Change the names")}>
      <Several
        bind:picked={mapIds}
        all={maps}
        href="/admin/forwarders/forwardmaps"
        label={$_t("Add a forward map")}
        none={$_t("The names stay as the device sends them.")}
        order={$_t("When two of them rename the same value, the upper one counts.")}
      />
      {#if mapIds.length && !decoderIds.length}
        <p class="mt-2.5 text-[13px]/5 text-warn">
          {$_t("This needs a decoder first, otherwise there are no names to change.")}
        </p>
      {/if}
    </Panel>
    <Panel title={$_t("4. Change it once more")}>
      <Several
        bind:picked={transformerIds}
        all={decoders}
        href="/admin/forwarders/decoders"
        label={$_t("Add a decoder")}
        none={$_t("It is sent as it is after step 3.")}
        order={$_t("From top to bottom. Each one gets what the one above it made.")}
      />
    </Panel>
    <Panel title={$_t("When sending fails")}>
      <div class="grid items-start gap-5 min-[480px]:grid-cols-2">
        <Field label={$_t("Try again")} hint={$_t("-1 never stops trying.")}>
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control"
              type="number"
              min="-1"
              step="1"
              required
              bind:value={maxAttempts}
            />
          {/snippet}
        </Field>
        <Field label={$_t("Seconds in between")}>
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control"
              type="number"
              min="1"
              step="any"
              required
              bind:value={wait}
            />
          {/snippet}
        </Field>
      </div>
    </Panel>
    <Panel title={$_t("Picture")}>
      <Picture
          square
          title={$_t("Picture of this template")}
          role={UserRoles.GUEST}
          bind:avatar
        />
    </Panel>
  {/snippet}
</EditorPage>
