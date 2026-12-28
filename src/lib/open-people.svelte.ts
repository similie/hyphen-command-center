import { UserApi } from "$lib/api";
import { LISTS } from "$lib/people";
import type { ListedPerson, PeopleList, PeoplePage } from "$lib/types";

const each = <T>(value: T) =>
  Object.fromEntries(LISTS.map(({ list }) => [list, value])) as Record<
    PeopleList,
    T
  >;
export type FoundPerson = { list: PeopleList; person: ListedPerson };

/** The four lists on the Users page, a page of each. */
export class People {
  public search = $state("");
  public pages = $state(each(1));
  public found = $state.raw(each<PeoplePage>({ people: [], count: 0 }));
  /** Somebody who was asked for, but is not on these pages of the lists. */
  private elsewhere = $state.raw<FoundPerson>();
  private readonly api = new UserApi();
  private asked = 0;

  private readList = async (list: PeopleList): Promise<PeoplePage> => {
    const found = await this.api.people(list, this.search, this.pages[list]);
    const last = Math.ceil(found.count / this.limit);
    // The last one on the last page was removed.
    if (found.people.length || !last || this.pages[list] <= last) return found;
    this.pages[list] = last;
    return this.readList(list);
  };
  public readonly limit = 30;

  public find = (uid?: string | null): FoundPerson | undefined => {
    if (!uid) return undefined;
    for (const { list } of LISTS) {
      const person = this.found[list].people.find((one) => one.uid === uid);
      if (person) return { list, person };
    }
    return this.elsewhere?.person.uid === uid ? this.elsewhere : undefined;
  };

  private locate = async (uid: string): Promise<FoundPerson | undefined> => {
    const all = await Promise.all(
      LISTS.map(({ list }) => this.api.people(list, uid)),
    );
    const at = all.findIndex(({ people }) => people.length);
    return at < 0
      ? undefined
      : { list: LISTS[at].list, person: all[at].people[0] };
  };

  /** Reads all four again. `uid` is who the page shows, wherever they are now. */
  public load = async (uid?: string | null) => {
    const mine = ++this.asked;
    const all = await Promise.all(LISTS.map(({ list }) => this.readList(list)));
    if (mine !== this.asked) return true;
    this.found = Object.fromEntries(
      LISTS.map(({ list }, i) => [list, all[i]]),
    ) as Record<PeopleList, PeoplePage>;
    this.elsewhere = undefined;
    if (uid && !this.find(uid)) {
      const found = await this.locate(uid);
      if (mine === this.asked) this.elsewhere = found;
    }
    return true;
  };
}
