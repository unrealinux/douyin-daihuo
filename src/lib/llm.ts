import OpenAI from "openai";
import { getLlmConfig } from "@/services/settingService";

export class LlmNotConfiguredError extends Error {
  constructor() { super("请先在设置页配置大模型 API Key"); this.name = "LlmNotConfiguredError"; }
}

/** 代理环境变量。openai SDK 默认用 node-fetch，它不读这些变量。 */
function proxyEnv() {
  return process.env.HTTPS_PROXY || process.env.HTTP_PROXY || "";
}

export async function getLlmClient(): Promise<OpenAI> {
  const cfg = await getLlmConfig();
  if (!cfg.apiKey) throw new LlmNotConfiguredError();
  const options: Record<string, unknown> = {
    apiKey: cfg.apiKey,
    baseURL: cfg.baseUrl || undefined,
  };
  // 设了代理就切到 Node 内置 fetch（配合 NODE_USE_ENV_PROXY=1 才会真正走代理）；
  // 不设代理时保持 SDK 默认行为。
  if (proxyEnv()) {
    options.fetch = globalThis.fetch.bind(globalThis);
  }
  return new OpenAI(options as unknown as ConstructorParameters<typeof OpenAI>[0]);
}
