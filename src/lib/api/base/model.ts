import { type BaseModel, type BaseUIDModel } from "$lib/types";
import { BaseApi } from "./base-api";

/** A request that was answered with something other than what it asked for. */
export class RequestError extends Error {
  public constructor(
    public readonly status: number,
    message = "",
  ) {
    super(message || `Status ${status}`);
  }
}

export abstract class ApiModel<
  T extends BaseModel | BaseUIDModel,
> extends BaseApi {
  protected readonly modelUrl: string;
  constructor(modelUrl: string, baseUrl: string = "/api/v1", external = false) {
    super(baseUrl, external);
    this.modelUrl = modelUrl;
  }

  protected override urlSet(
    path: string,
    params?: Partial<
      T & { limit?: number; skip?: number; descending?: boolean }
    >,
  ): string {
    return super.urlSet(`${this.modelUrl}/${path}`, params);
  }

  /** The answer, or an error with the reason when it was refused. */
  protected async answer<R>(response: Response): Promise<R> {
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new RequestError(
        response.status,
        body?.message || response.statusText,
      );
    }
    return body;
  }

  public async findAll(): Promise<T[]> {
    const results = await this.get(this.urlSet(""));
    return results.json();
  }

  public async find(where: Partial<T>): Promise<T[]> {
    const results = await this.get(this.urlSet("", where));
    return results.json();
  }

  public async create(content: Partial<T>): Promise<T> {
    const results = await this.post(this.urlSet(""), this.parseBody(content));
    return results.json();
  }

  public async destroy(where: Partial<T>) {
    const results = await this.delete(this.urlSet(""), this.parseBody(where));
    return results.json();
  }

  public async update(values: Partial<T>, where: any): Promise<T> {
    const results = await this.put(
      this.urlSet(""),
      this.parseBody({
        values,
        where,
      }),
    );
    const data = await results.json();
    return Array.isArray(data) ? data.pop() : data;
  }
}
