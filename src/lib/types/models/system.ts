import type { BaseUIDModel, UUID } from "./base-model";
import type { UserRoles } from "./user";
export interface SiteRoutingModel extends BaseUIDModel {
  pageName: string;
  path: string;
  public: boolean;
  description?: string;
  active: boolean;
  params: Record<string, any>;
  role: UserRoles;
  config: UUID;
  method?: string;
}
