import {
  TimePeriod,
  DateHelper,
  timeConstants,
} from "@similie/shared-microservice-utils";
type Operator = "gt" | "lt" | "gte" | "lte" | "like" | "ilike" | "between";

/**
 * A comparison for ModelQuery.where. It is a class so that it can only be made
 * by server code: JSON from a request never becomes one.
 */
export class Comparison {
  constructor(
    public readonly operator: Operator,
    public readonly value: any,
  ) {}
}

const minutesAgo = (time: number) =>
  new Date(
    new DateHelper(timeConstants.now_).minus(time, TimePeriod.minutes).toISO,
  );

export const greaterThanModelSearch = (time: number) =>
  new Comparison("gt", minutesAgo(time));

export const greaterThanEqualModelSearch = (time: number) =>
  new Comparison("gte", minutesAgo(time));

export const minutesElapse = (readyDate: Date, minInterval: number) => {
  return new DateHelper(readyDate).isBefore(
    new DateHelper(timeConstants.now_).minus(minInterval, TimePeriod.minutes),
  );
};
