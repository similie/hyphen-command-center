import { DeviceProblemModel, LocalSocket, type IDeviceProblem } from "$lib/api";
import { countOf, openFirst } from "$lib/problems";

const TOPIC = "problems";

/** The problems of all devices, or of one, kept up to date while a page is open. */
export class Problems {
  /** Open ones, and those that ended in the last 24 hours. */
  public list = $state.raw<IDeviceProblem[]>([]);
  public loaded = $state(false);
  public readonly open = $derived.by(() => openFirst(this.list));
  public readonly count = $derived.by(() => countOf(this.list));

  private readonly api = new DeviceProblemModel();
  /** What came in while the list was on its way, which is newer than the list. */
  private meanwhile?: IDeviceProblem[];

  public constructor(private readonly device?: string) {}

  public of = (device: unknown) =>
    this.open.filter((problem) => problem.device === String(device));

  public load = async () => {
    const meanwhile: IDeviceProblem[] = (this.meanwhile = []);
    this.list = await this.api.recent(this.device);
    meanwhile.forEach(this.merge);
    if (this.meanwhile === meanwhile) this.meanwhile = undefined;
    this.loaded = true;
  };

  private merge = (problem: IDeviceProblem) => {
    const others = this.list.filter(({ id }) => id !== problem.id);
    this.list = [problem, ...others];
  };
  private changed = (problem: IDeviceProblem) => {
    if (this.device && problem.device !== this.device) return;
    this.meanwhile?.push(problem);
    this.merge(problem);
  };

  // ---------- what people do with them
  public take = async (id: string) => this.changed(await this.api.take(id));
  public release = async (id: string) => this.changed(await this.api.release(id));
  public close = async (id: string) => this.changed(await this.api.close(id));

  /** Gives back how to stop. */
  public follow = () => {
    LocalSocket.instance.listen(TOPIC, this.changed);
    return () => LocalSocket.instance.forget(TOPIC, this.changed);
  };
}
