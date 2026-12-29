import type { BaseModel, BaseUIDModel } from "../models";

/**
 * The HTTP method for a given request
 */
export enum HttpMethod {
  GET = "GET",
  POST = "POST",
  PUT = "PUT",
  DELETE = "DELETE",
  PATCH = "PATCH",
  ALL = "*",
}

export type PutQueryModel<T extends BaseModel | BaseUIDModel> = {
  where: any;
  values: Partial<T>;
};
