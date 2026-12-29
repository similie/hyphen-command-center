import {
  Queue,
  Worker,
  type ConnectionOptions,
  type QueueOptions,
  type WorkerOptions,
  type Job,
  type JobsOptions,
} from "bullmq";
import { surviveOutages } from "./redis";

const getRedisConfig = () => {
  return process.env.REDIS_CONFIG_URL || "redis://localhost:6379/1";
};

export type JobValue = Job;
export type qOptions = QueueOptions;
export type wOptions = WorkerOptions;
export type JOpt = JobsOptions;
export class QueueManager {
  private readonly _connection: ConnectionOptions;
  private static _instance: QueueManager | undefined;
  private readonly _qMap: Map<string, Queue>;
  private readonly _wMap: Map<string, Worker>;
  private constructor() {
    this._connection = { url: getRedisConfig() };
    this._qMap = new Map<string, Queue>();
    this._wMap = new Map<string, Worker>();
  }

  public get connection() {
    return this._connection;
  }

  public get queueOpt() {
    return { connection: this.connection };
  }

  public get workerOption() {
    const opt: wOptions = {
      connection: this._connection,
      removeOnFail: { count: 500, age: 3600 },
      removeOnComplete: { count: 500, age: 3600 },
    };
    return opt;
  }

  static get get(): QueueManager {
    if (!this._instance) {
      this._instance = new QueueManager();
    }
    return this._instance;
  }

  public add(name: string, JOpt = {}): Promise<JobValue> {
    if (!this._qMap.has(name)) {
      throw new Error("This queue hasn't been initialize");
    }
    return this._qMap.get(name)!.add(name, JOpt);
  }

  public queue(
    name: string,
    opt: qOptions = { connection: this._connection },
  ): Queue {
    if (!opt.connection) {
      opt.connection = this._connection;
    }
    const q = new Queue(name, opt);
    surviveOutages(q, `queue ${name}`);
    this._qMap.set(name, q);
    return q;
  }

  public worker(
    name: string,
    cb: (job: JobValue) => Promise<any>,
    opt: wOptions = this.workerOption,
  ): Worker {
    if (!opt.connection) {
      opt.connection = this._connection;
    }

    if (!this._qMap.has(name)) {
      this.queue(name);
    }

    const w = new Worker(name, cb, opt);
    surviveOutages(w, `work ${name}`);
    this._wMap.set(name, w);
    return w;
  }
}
