import { Refused } from "../ellipsies/models/base";
import { type SiteConfig } from "$lib";
import { ApiModel } from "../base";
export class SiteConfigApi extends ApiModel<SiteConfig> {
  public constructor() {
    super("config/site");
  }

  public override async update(values: Partial<SiteConfig>, where: any) {
    const response = await this.put(
      this.urlSet(""),
      this.parseBody({ values, where }),
    );
    const answer = await response.json().catch(() => undefined);
    if (!response.ok) throw new Refused(response.status, answer?.message);
    return (Array.isArray(answer) ? answer.pop() : answer) as SiteConfig;
  }

  /** Changes which device problems are emailed. Gives back all of them. */
  public async emailProblems(changes: Record<string, boolean>) {
    const response = await fetch("/api/v1/config/problem-emails", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    const answer = await response.json().catch(() => undefined);
    if (!response.ok) throw new Refused(response.status, answer?.message);
    return answer as Record<string, boolean>;
  }
}
