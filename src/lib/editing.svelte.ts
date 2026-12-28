import type { IEntity } from "@similie/model-connect-entities";
import { Refused, type HyphenModel } from "$lib/api/ellipsies/models/base";
import { t } from "$lib/i18n";
import { changesTo, clashes } from "$lib/utils/clashes";

/** The reason the API gave, or else these words. */
export const whyNot = (error: unknown, otherwise: string) =>
  error instanceof Refused && error.status < 500 && error.message
    ? t(error.message)
    : otherwise;

/** Saves and deletes one record, and says why when that doesn't work. */
export class Editing<T extends IEntity> {
  public busy = $state(false);
  public problem = $state("");
  /** Someone else changed the same thing since this page read it. */
  public clash = $state(false);
  public removing = $state(false);

  public constructor(
    private readonly api: HyphenModel<T>,
    private readonly original?: T,
  ) {}

  private async changedByOthers(ours: Partial<T>) {
    const { id } = this.original!;
    const now = await this.api.find({ id } as any).fetchOne();
    return !!now && clashes(this.original!, ours, now as T).length > 0;
  }

  private async attempt<V>(work: () => Promise<V>): Promise<V | undefined> {
    this.busy = true;
    this.problem = "";
    this.clash = false;
    try {
      return await work();
    } catch (error) {
      console.error("Error saving:", error);
      this.problem = whyNot(
        error,
        t("Nothing was changed. Try again in a moment."),
      );
    } finally {
      this.busy = false;
    }
  }

  /** Gives back what was saved, or nothing when it wasn't. */
  public save(values: Partial<T>, evenSo = false): Promise<T | undefined> {
    this.removing = false;
    return this.attempt(async () => {
      const { original } = this;
      if (!original) return this.api.put(undefined, values);
      const ours = changesTo(original, values);
      if (!Object.keys(ours).length) return original;
      if (!evenSo && (await this.changedByOthers(ours))) {
        this.clash = true;
        return undefined;
      }
      return this.api.put(original.id as string, ours);
    });
  }

  public remove(): Promise<boolean | undefined> {
    this.removing = true;
    return this.attempt(async () => {
      await this.api.remove(this.original?.id as string);
      return true;
    });
  }
}
