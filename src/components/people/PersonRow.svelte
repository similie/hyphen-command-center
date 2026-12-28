<script lang="ts">
  import { page } from "$app/state";
  import { _t, clock, type ListedPerson, type PeopleList } from "$lib";
  import { linkLasts, whenSaid } from "$lib/people";
  import { ROLE_ABOUT, ROLE_NAMES } from "$lib/roles";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** One person in a list. They open next to it. */
  let {
    list,
    person,
    chosen,
  }: { list: PeopleList; person: ListedPerson; chosen: boolean } = $props();

  const me = $derived(person.uid === page.data.session?.user?.uid);
  const role = $derived(list === "blocked" ? 0 : person.role);
  const about = $derived(
    list === "invited" && person.until
      ? linkLasts(person.until, $clock)
      : { text: ROLE_ABOUT[role] },
  );
  const when = $derived(
    me
      ? { text: "Now" }
      : whenSaid(list, person, $clock, (at) =>
          ago(at, $clock, $locale ?? undefined),
        ),
  );
</script>

<a
  href="/users?person={person.uid}"
  data-sveltekit-noscroll
  data-sveltekit-keepfocus
  aria-current={chosen ? "true" : undefined}
  class="grid gap-x-4 gap-y-1 px-3.5 py-3 no-underline hover:bg-tint min-[620px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,8rem)] {chosen
    ? 'bg-tint'
    : ''}"
>
  <span class="min-w-0 [overflow-wrap:anywhere]">
    <span class="block font-medium"
      >{person.name}{#if me}{" "}<span class="font-normal text-muted"
          >{$_t("you")}</span
        >{/if}</span
    >
    <span class="block text-[13px]/5 text-muted">{person.email}</span>
  </span>
  <span class="min-w-0">
    <span class="block font-medium">{$_t(ROLE_NAMES[role])}</span>
    <span class="block text-[13px]/5 text-muted"
      >{$_t(about.text, { values: about.values })}</span
    >
  </span>
  <span class="text-[13px]/5 text-muted min-[620px]:text-right"
    >{$_t(when.text, { values: when.values })}</span
  >
</a>
