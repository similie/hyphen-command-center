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
}
