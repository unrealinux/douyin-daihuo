#!/usr/bin/env node
/**
 * 带代理启动开发服务器。
 *
 * openai SDK 自己的 node-fetch 不读 HTTPS_PROXY，只有 Node 内置 fetch 认代理，
 * 而内置 fetch 需要 NODE_USE_ENV_PROXY=1。这个包装脚本负责把两个变量都设好，
 * 免得在 cmd / PowerShell / git-bash 里各写一套语法。
 */
import { spawn } from "node:child_process";
import { connect } from "node:net";
import { createRequire } from "node:module";

const port = process.env.PROXY_PORT || "10809";
const proxy = process.env.HTTPS_PROXY || `http://127.0.0.1:${port}`;

const isOpen = await new Promise((resolve) => {
  const socket = connect({ host: "127.0.0.1", port: Number(port) });
  socket.setTimeout(800);
  socket.on("connect", () => { socket.destroy(); resolve(true); });
  socket.on("timeout", () => { socket.destroy(); resolve(false); });
  socket.on("error", () => resolve(false));
});

if (!isOpen) {
  console.error(`[dev:proxy] 127.0.0.1:${port} 没有在监听，代理客户端可能没开。`);
  console.error(`[dev:proxy] 仍然继续启动；生成文案会因为连不上大模型而失败。`);
  console.error(`[dev:proxy] 换端口：PROXY_PORT=7890 npm run dev:proxy`);
} else {
  console.log(`[dev:proxy] 使用代理 ${proxy}`);
}

// 直接跑 next 的入口，不经过 npx/.cmd，避开 Windows 下 shell 与参数转义的坑
const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, "dev", "-H", "127.0.0.1"], {
  stdio: "inherit",
  env: { ...process.env, NODE_USE_ENV_PROXY: "1", HTTP_PROXY: proxy, HTTPS_PROXY: proxy },
});
child.on("exit", (code) => process.exit(code ?? 0));
