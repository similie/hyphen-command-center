<script lang="ts">
  import { afterNavigate, goto, invalidate } from "$app/navigation";
  import { page } from "$app/state";
  import { PaginationControls } from "$components";
  import Loaded from "$components/fleet/Loaded.svelte";
  import InviteForm from "$components/people/InviteForm.svelte";
  import PersonPanel from "$components/people/PersonPanel.svelte";
  import PersonRow from "$components/people/PersonRow.svelte";
  import RolesTable from "$components/people/RolesTable.svelte";
  import { Button, EmptyState, Panel } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import { _t, Debounce, type PeopleList } from "$lib";
  import { People } from "$lib/open-people.svelte";
  import { LISTS } from "$lib/people";
  import { untrack } from "svelte";
  /** Who can sign in, and what they can do. */
  const people = new People();
  let inviting = $state(false);

  const asked = $derived(page.url.searchParams.get("person"));
  const first = $derived(
    people.found.waiting.people[0] ?? people.found.people.people[0],
  );
  // Stays with the same person when somebody else asks to join meanwhile.
  let start = $state<string>();
  $effect(() => {
    if (!people.find(start)) start = first?.uid;
  });
  const chosen = $derived(people.find(asked) ?? people.find(start));

  const load = () => people.load(untrack(() => asked));
  const reload = async () => {
    await load().catch((error) => console.error("Error reading people:", error));
  };
  const searched = new Debounce().bounce(() => {
    for (const { list } of LISTS) people.pages[list] = 1;
    return reload();
  }, 300);
  const turn = (list: PeopleList, to: number) => {
    people.pages[list] = to;
    return reload();
  };
  /** The menu says how many wait, so it has to hear about it too. */
  const changed = async () => {
    await Promise.all([load(), invalidate("app:waiting")]);
  };
  const invited = async (uid: string) => {
    await goto(`/users?person=${uid}`, { noScroll: true, keepFocus: true });
    await people.load(uid);
  };

  let panel = $state<HTMLElement>();
  afterNavigate(({ type }) => {
    if (!asked || type === "enter" || inviting) return;
    // On a phone the person is below the lists.
    if (innerWidth < 900)
      panel?.scrollIntoView({ block: "start", behavior: "smooth" });
    else panel?.closest("[data-scroll]")?.scrollTo(0, 0);
  });
</script>

<Page title={$_t("Users")}>
  {#snippet lead()}{$_t("Who can sign in, and what they can do.")}{/snippet}
  {#snippet actions()}
    <Button kind="main" onclick={() => (inviting = true)}
      >{$_t("Invite someone")}</Button
    >
  {/snippet}
  <Loaded {load}>
    <Columns follow>
      {#snippet main()}
        <input
          type="search"
          class="control max-w-xl"
          aria-label={$_t("Search people")}
          placeholder={$_t("Search by name, email or username")}
          bind:value={people.search}
          oninput={searched}
        />
        {#each LISTS as { list, title } (list)}
          {@const { people: some, count } = people.found[list]}
          {#if some.length}
            <Panel title={$_t(title)} flush>
              {#snippet aside()}
                <span class="text-[13px]/5 text-muted tabular-nums">{count}</span>
              {/snippet}
              <ul class="divide-y divide-hairline">
                {#each some as person (person.uid)}
                  <li>
                    <PersonRow
                      {list}
                      {person}
                      chosen={person.uid === chosen?.person.uid}
                    />
                  </li>
                {/each}
              </ul>
              {#if count > people.limit}
                <div class="border-t border-hairline px-3.5 py-3">
                  <PaginationControls
                    {count}
                    limit={people.limit}
                    bind:currentPage={
                      () => people.pages[list], (to) => (people.pages[list] = to)
                    }
                    onChange={() => turn(list, people.pages[list])}
                  />
                </div>
              {/if}
            </Panel>
          {/if}
        {/each}
        {#if people.search.trim() && !LISTS.some(({ list }) => people.found[list].count)}
          <Panel flush>
            <EmptyState
              title={$_t("Nobody matches that")}
              text={$_t("Look for part of a name, an email address or a username.")}
            />
          </Panel>
        {/if}
        <RolesTable />
      {/snippet}
      {#snippet side()}
        <div class="scroll-mt-20" bind:this={panel}>
          {#if chosen}
            {#key `${chosen.list} ${chosen.person.uid} ${chosen.person.role}`}
              <PersonPanel found={chosen} onchange={changed} />
            {/key}
          {/if}
        </div>
      {/snippet}
    </Columns>
  </Loaded>
</Page>

<InviteForm bind:open={inviting} oninvited={invited} />
