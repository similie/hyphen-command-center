import type { PgTableWithColumns } from "drizzle-orm/pg-core";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { db } from "./db.server";
import type { BaseModel, BaseUIDModel } from "$lib/types";
import { Comparison } from "$lib/server/utils/tools";
import {
  and,
  eq,
  gt,
  gte,
  lt,
  lte,
  sql,
  inArray,
  getTableColumns,
  ilike,
  like,
  between,
} from "drizzle-orm";

export class ModelQuery<T extends BaseModel | BaseUIDModel> {
  protected db: PostgresJsDatabase<Record<string, never>>;
  constructor(protected table: PgTableWithColumns<any>) {
    // table: increase scope to protected??
    this.db = db;
  }

  public convertTableValues<T extends BaseModel | BaseUIDModel>(
    values: any,
    table: PgTableWithColumns<any>,
  ): T | T[] {
    const isArray = Array.isArray(values);

    const store: T[] = [];
    const columns = getTableColumns(table);
    const rows = [...(isArray ? values : [values])];
    for (const row of rows) {
      const value: T = { ...row };
      for (const col in columns) {
        const name = columns[col].name as keyof T;
        value[col as keyof T] = row[name];
      }
      store.push(value);
    }
    return isArray ? store : store[0];
  }

  private omitBase(values: Partial<T>) {
    const send = {
      ...values,
    };
    const omit = ["id", "uid", "created_at", "updated_at"];
    for (const key of omit) {
      delete send[key as keyof T];
    }
    return send;
  }

  public snakeToCamelCase(obj: Record<string, any>) {
    const omit = ["id", "uid", "created_at", "updated_at"];
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        if (omit.includes(key)) {
          continue;
        }
        const newKey = key.replace(/_([a-z])/g, (g) => g[1].toUpperCase());
        if (newKey !== key) {
          obj[newKey] = obj[key];
          delete obj[key];
        }
      }
    }
    return obj;
  }

  public select() {
    return this.db.select().from(this.table);
  }

  public allSelect() {
    return this.select();
  }

  public async findOne(where: Partial<Record<keyof T, any>>) {
    const found = await this.find(where);
    if (found.length > 1) {
      throw new Error("The query did not select a unique value");
    }
    return found.pop();
  }

  public find(where: Partial<Record<keyof T, any>>): Promise<T[]> {
    return this.select().where(this.where(where));
  }

  public async count(where: Partial<Record<keyof T, any>>) {
    const count = this.db.$count(this.table, this.where(where));
    const values = await count;
    return values;
  }

  public async countAll() {
    const count = this.db.$count(this.table);
    const values = await count;
    return values;
  }

  public async createOne(values: Partial<T>): Promise<T | null> {
    const insert = await this.insert(values);
    const value = insert.pop();
    if (!value) {
      return null;
    }
    return value as unknown as T;
  }

  public insert(values: Partial<T>) {
    return this.db.insert(this.table).values(values).returning();
  }

  public insertMany(values: Partial<T>[]): Promise<T[]> {
    return this.db
      .insert(this.table)
      .values(values)
      .returning() as unknown as Promise<T[]>;
  }

  public update(
    values: Partial<T>,
    where: Partial<Record<keyof T, any>>,
  ): Promise<T[]> {
    this.requireFilter(where);
    return this.db
      .update(this.table)
      .set(this.omitBase(values))
      .where(this.where(where))
      .returning() as unknown as Promise<T[]>;
  }

  /** An empty filter would match every row. */
  private requireFilter(where: Partial<Record<keyof T, any>>) {
    if (!Object.keys(where ?? {}).length) {
      throw new Error("Choose what to change");
    }
  }

  public destroy(values: Partial<T>) {
    this.requireFilter(values);
    return this.db
      .delete(this.table)
      .where(this.where(values))
      .returning() as unknown as Promise<T[] | null>;
  }

  public executeRaw(query: string) {
    return this.db.execute(sql.raw(query));
  }

  /**
   * Plain values must be equal, a list matches any of its values, and other
   * comparisons need a Comparison. Anything else is refused, so a request body
   * can't widen a search.
   */
  public where(values: Partial<Record<keyof T, any>>) {
    const columns = getTableColumns(this.table);
    const whereClauses = Object.entries<unknown>(values).map(([key, value]) => {
      if (!Object.hasOwn(columns, key)) {
        throw new Error(`Unknown column: ${key}`);
      }
      const column = this.table[key];
      if (Array.isArray(value)) {
        return inArray(column, value.map(this.plainValue));
      }
      if (value instanceof Comparison) {
        return this.toCondition(column, value);
      }
      return eq(column, this.plainValue(value));
    });

    return and(...whereClauses);
  }

  private plainValue(value: unknown) {
    if (value && typeof value === "object" && !(value instanceof Date)) {
      throw new Error("Unsupported search value");
    }
    return value;
  }

  private toCondition(column: any, { operator, value }: Comparison) {
    switch (operator) {
      case "gt":
        return gt(column, value);
      case "lt":
        return lt(column, value);
      case "gte":
        return gte(column, value);
      case "lte":
        return lte(column, value);
      case "like":
        return like(column, `%${value}%`);
      case "ilike":
        return ilike(column, `%${value}%`);
      case "between":
        if (!value?.start || !value?.end) {
          throw new Error("Invalid 'between' query");
        }
        return between(column, value.start, value.end);
      default:
        throw new Error(`Unsupported operator: ${operator}`);
    }
  }
}
