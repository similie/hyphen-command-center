<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Panel, Switch } from "$components/ui";
  import {
    _t,
    siteConfig,
    SiteConfigApi,
    siteUser,
    t,
    UserRoles,
    type ProblemKind,
  } from "$lib";
  import { emailsIn, KINDS, RULES, TITLES } from "$lib/problems";
  /** What counts as a problem, and which ones are emailed. */
  const role = $derived($siteUser?.role ?? UserRoles.BLOCKED);
  const manages = $derived(role >= UserRoles.MANAGER);
  const decides = $derived(role >= UserRoles.USER_MANAGER);
  const emails = $derived(emailsIn($siteConfig.problemEmails));

  const change = async (kind: ProblemKind, on: boolean) => {
    const before = $siteConfig.problemEmails;
    siteConfig.update((config) => ({
      ...config,
      problemEmails: { ...before, [kind]: on },
    }));
    try {
      const problemEmails = await new SiteConfigApi().emailProblems({ [kind]: on });
      siteConfig.update((config) => ({ ...config, problemEmails }));
    } catch (error: any) {
      console.error("Error changing the emails:", error);
      siteConfig.update((config) => ({
        ...config,
        problemEmails: { ...config.problemEmails, [kind]: !on },
      }));
      Toast.error(t("The switch was not saved. Try again in a moment."));
    }
  };
</script>

<Panel title={$_t("What counts as a problem")} flush>
  {#snippet aside()}
    {#if manages}<span class="text-[13px]/5 text-muted">{$_t("Email")}</span>{/if}
  {/snippet}
  <ul class="divide-y divide-hairline">
    {#each KINDS as kind (kind)}
      <li class="flex items-center justify-between gap-4 px-3.5 py-2.5">
        <span>
          <span class="block text-sm font-medium">{$_t(TITLES[kind])}</span>
          <span class="block text-[13px]/5 text-muted">{$_t(RULES[kind])}</span>
        </span>
        {#if decides}
          <Switch
            hideLabel
            label={$_t("Email about: {problem}", {
              values: { problem: $_t(TITLES[kind]) },
            })}
            bind:checked={() => emails[kind], (on) => change(kind, on)}
          />
        {:else if manages}
          <span class="flex-none text-[13px]/5 text-muted"
            >{emails[kind] ? $_t("On") : $_t("Off")}</span
          >
        {/if}
      </li>
    {/each}
  </ul>
  <p class="border-t border-hairline p-3.5 text-[13px]/5 text-muted">
    {#if manages}
      {$_t(
        "A switch that is on emails everyone who looks after devices. What starts within ten minutes goes in one email, and nothing is sent if it recovers or somebody takes it before then.",
      )}
    {/if}
    {$_t("These are the normal limits. A device profile can have its own.")}
  </p>
</Panel>
