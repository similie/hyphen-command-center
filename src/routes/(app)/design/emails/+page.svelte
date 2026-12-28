<script lang="ts">
  import { page } from "$app/state";
  import { Panel } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import { DESIGN } from "../tabs";

  // Only for developers, so these words are not translated.
  type Email = {
    name: string;
    when: string;
    subject: string;
    html: string;
    text: string;
  };
  const emails = $derived(page.data.emails as Email[]);
  let chosen = $state(0);
  const email = $derived(emails[chosen]);
</script>

<Page title="Emails" back={{ href: "/", label: "Fleet" }} tabs={DESIGN}>
  {#snippet lead()}Plain enough to survive any mail app, with one thing to do in
    each.{/snippet}
  <Columns>
    {#snippet main()}
      <Panel title={email.subject} flush class="overflow-hidden">
        <iframe
          title={email.subject}
          srcdoc={email.html}
          sandbox=""
          class="h-[560px] w-full border-0 bg-white"
        ></iframe>
      </Panel>
      <Panel title="For apps that show only text">
        <pre class="break-words whitespace-pre-wrap">{email.text}</pre>
      </Panel>
    {/snippet}
    {#snippet side()}
      <Panel title="Emails" flush>
        {#each emails as { name, when }, i (name)}
          <button
            type="button"
            aria-current={i === chosen}
            class="block w-full border-b border-hairline px-3.5 py-3 text-left last:border-b-0 hover:bg-tint aria-current:bg-tint"
            onclick={() => (chosen = i)}
          >
            <span class="block font-medium">{name}</span>
            <span class="text-[13px]/5 text-muted">{when}</span>
          </button>
        {/each}
      </Panel>
    {/snippet}
  </Columns>
</Page>
