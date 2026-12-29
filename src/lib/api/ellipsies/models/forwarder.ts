import { HttpMethod } from "@similie/http-connector";
import type {
  IDecoder,
  IForwarders,
  IForwarderTemplate,
  IForwardMap,
  IParameters,
} from "../types";
import { HyphenModel } from "./base";
export class ParametersModel extends HyphenModel<IParameters> {
  constructor() {
    super("parameters");
  }
}

export class DecoderModel extends HyphenModel<IDecoder> {
  constructor() {
    super("decoders");
  }

  async testDecoder(payload: {
    topic: string;
    message: string;
    payload: string;
    decoder: Partial<IDecoder>;
  }): Promise<{ results: any }> {
    const thisUrl = this.formatUrl(`test`);
    return this.connect<{ results: any }>(thisUrl, HttpMethod.POST, payload);
  }
}

export class ForwardMapModel extends HyphenModel<IForwardMap> {
  constructor() {
    super("forwardmaps");
  }
}

export class ForwardersModel extends HyphenModel<IForwarders> {
  constructor() {
    super("forwarders");
  }
}

export class ForwarderTemplatesModel extends HyphenModel<IForwarderTemplate> {
  constructor() {
    super("forwardtemplates");
  }
}
