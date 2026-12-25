#!/usr/bin/env node

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const __dirname = path.dirname(new URL(import.meta.url).pathname);
const skillRoot = path.resolve(__dirname, "..");
const defaultConfigPath = path.join(skillRoot, "config.json");

const ENDPOINTS = {
  replica: { method: "POST", path: "/api/public/replica/item-detail", needsPayload: true, scope: "replica" },
  image: { method: "POST", path: "/api/public/generate/image", needsPayload: true, scope: "image", generate: "image" },
  video: { method: "POST", path: "/api/public/generate/video", needsPayload: true, scope: "video", generate: "video" },
  "image-result": { method: "GET", path: "/api/public/generate/image/requests", needsRequestId: true, scope: "image" },
  "video-result": { method: "GET", path: "/api/public/generate/video/requests", needsRequestId: true, scope: "video" },
  "image-models": { method: "GET", path: "/api/public/generate/image/models", scope: "image" },
  "video-models": { method: "GET", path: "/api/public/generate/video/models", scope: "video" },
};

const DEFAULT_API_BASE_URL = "https://lluban.com";
const DEFAULT_TIMEOUT_SECONDS = { image: 600, video: 1800 };
const DEFAULT_POLL_SECONDS = 5;
const IN_PROGRESS = new Set(["submitting", "running"]);
const EXIT_WAIT_TIMEOUT = 3;

class ApiError extends Error {}

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i += 1) {
    const cur = argv[i];
    if (!cur.startsWith("--")) continue;
    const key = cur.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) { out[key] = true; continue; }
    out[key] = next; i += 1;
  }
  return out;
}

function readJsonFile(p) { return JSON.parse(fs.readFileSync(p, "utf-8")); }
function readJsonFileIfExists(p) { try { return fs.existsSync(p) ? readJsonFile(p) : null; } catch { return null; } }

function readConfig(configPath) {
  const resolved = path.resolve(process.cwd(), configPath || defaultConfigPath);
  const value = readJsonFileIfExists(resolved);
  return (value && typeof value === "object" && !Array.isArray(value)) ? value : {};
}

function normalizeBaseUrl(v) { return String(v || "").trim().replace(/\/+$/, ""); }
function normalizeUrl(baseUrl, raw) {
  const text = String(raw || "").trim();
  if (!text) return "";
  if (/^(https?:)?\/\//i.test(text) || /^data:/i.test(text)) return text;
  const normalizedPath = text.startsWith("/") ? text : `/${text}`;
  return `${baseUrl}${normalizedPath}`;
}

function inferMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "application/octet-stream";
}

function pickUploadUrl(apiBaseUrl, payload) {
  if (typeof payload === "string") return normalizeUrl(apiBaseUrl, payload);
  if (!payload || typeof payload !== "object") return "";
  if ("code" in payload && payload.code !== 0 && payload.code !== 200) {
    throw new Error(payload.msg || "upload failed");
  }
  const data = payload.data && typeof payload.data === "object" ? payload.data : payload.data;
  const candidates = [
    data?.path,
    data?.url,
    data?.file_url,
    data?.fileUrl,
    data?.src,
    payload.path,
    payload.url,
    payload.file_url,
    payload.fileUrl,
    payload.src,
  ];
  for (const candidate of candidates) {
    const normalized = normalizeUrl(apiBaseUrl, candidate);
    if (normalized) return normalized;
  }
  return "";
}

function collectMultiArgs(args, key) {
  const values = [];
  for (let i = 2; i < process.argv.length; i += 1) {
    if (process.argv[i] !== `--${key}`) continue;
    const next = process.argv[i + 1];
    if (next && !next.startsWith("--")) values.push(next);
  }
  const direct = args[key];
  if (typeof direct === "string" && direct.trim() && !values.includes(direct)) values.push(direct);
  return values;
}

function parsePayload(args) {
  if (typeof args.payload === "string" && args.payload.trim()) return JSON.parse(args.payload);
  if (typeof args.payloadFile === "string" && args.payloadFile.trim()) {
    return readJsonFile(path.resolve(process.cwd(), args.payloadFile.trim()));
  }
  return null;
}

function printHelp() {
  process.stdout.write(
    [
      "Xiangyu API caller",
      "",
      "Usage:",
      `  --endpoint <${Object.keys(ENDPOINTS).join("|")}>`,
      "  --payload '<json>'   |  --payloadFile <path>",
      "  --productImageFile <path>     repeatable, uploads local product image before replica",
      "",
      "Generation (image | video):",
      "  --imageFile <path>            repeatable, uploads a local reference image into payload.urls",
      "  --firstFrameFile <path>       video only, uploads a local image into payload.firstFrameUrl",
      "  --lastFrameFile <path>        video only, uploads a local image into payload.lastFrameUrl",
      "  --requestId <id>              idempotency key; reusing it returns the original task, never a new charge",
      "  --wait                        poll until the task reaches a terminal status",
      "  --timeoutSeconds <n>          wait limit, default image=600 video=1800; the task keeps running after it",
      "  --pollSeconds <n>             poll interval, default 5",
      "",
      "Results (image-result | video-result):",
      "  --requestId <id>              required; add --wait to poll",
      "",
      "  --apiBaseUrl <url>   --apiKey <sk-xxx>   --config <path>",
      "",
    ].join("\n"),
  );
}

async function uploadImageFile(apiBaseUrl, filePath) {
  const resolved = path.resolve(process.cwd(), String(filePath || "").trim());
  if (!fs.existsSync(resolved)) throw new Error(`Product image file not found: ${resolved}`);
  const bytes = fs.readFileSync(resolved);
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: inferMimeType(resolved) }), path.basename(resolved));
  const resp = await fetch(`${apiBaseUrl}/api/upload/image`, {
    method: "POST",
    body: form,
  });
  const text = await resp.text();
  let parsed;
  try { parsed = text.trim() ? JSON.parse(text) : null; } catch { parsed = text; }
  if (!resp.ok) throw new Error(`Upload failed HTTP ${resp.status}: ${typeof parsed === "string" ? parsed : JSON.stringify(parsed)}`);
  const url = pickUploadUrl(apiBaseUrl, parsed);
  if (!url) throw new Error(`Upload succeeded but response has no usable URL: ${typeof parsed === "string" ? parsed : JSON.stringify(parsed)}`);
  return url;
}

async function callApi(apiBaseUrl, apiKey, endpoint, urlPath, payload, extraHeaders = {}) {
  const headers = { Authorization: `Bearer ${apiKey}`, ...extraHeaders };
  if (payload !== null) headers["Content-Type"] = "application/json";
  const resp = await fetch(`${apiBaseUrl}${urlPath}`, {
    method: endpoint.method,
    headers,
    body: payload !== null ? JSON.stringify(payload) : undefined,
  });
  const text = await resp.text();
  let parsed;
  try { parsed = text.trim() ? JSON.parse(text) : null; } catch { parsed = text; }
  if (!resp.ok) {
    throw new ApiError(`HTTP ${resp.status} ${resp.statusText}\n${typeof parsed === "string" ? parsed : JSON.stringify(parsed)}`);
  }
  if (parsed && typeof parsed === "object" && parsed.code !== undefined && parsed.code !== 200) {
    throw new ApiError(`API error code=${parsed.code} msg=${parsed.msg || ""}`);
  }
  return parsed;
}

function positiveNumber(value, fallback, name) {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new ApiError(`${name} must be a positive number`);
  return n;
}

async function attachGenerationFiles(apiBaseUrl, kind, payload, args) {
  const files = collectMultiArgs(args, "imageFile");
  if (files.length) {
    const urls = Array.isArray(payload.urls) ? payload.urls.map((v) => String(v || "").trim()).filter(Boolean) : [];
    for (const filePath of files) urls.push(await uploadImageFile(apiBaseUrl, filePath));
    payload.urls = urls;
  }
  for (const [flag, field] of [["firstFrameFile", "firstFrameUrl"], ["lastFrameFile", "lastFrameUrl"]]) {
    if (typeof args[flag] !== "string") continue;
    if (kind !== "video") throw new ApiError(`--${flag} is only supported by the video endpoint`);
    payload[field] = await uploadImageFile(apiBaseUrl, args[flag]);
  }
}

function printResult(parsed) {
  process.stdout.write((typeof parsed === "string" ? parsed : JSON.stringify(parsed, null, 2)) + "\n");
}

function resultCommand(kind, requestId) {
  return `--endpoint ${kind}-result --requestId ${requestId}`;
}

// Polling only reads task state. A failed read says nothing about the generation, so transient
// network and gateway errors keep polling; API errors such as a revoked key are surfaced at once.
async function waitForResult(apiBaseUrl, apiKey, kind, requestId, args) {
  const timeoutMs = positiveNumber(args.timeoutSeconds, DEFAULT_TIMEOUT_SECONDS[kind], "--timeoutSeconds") * 1000;
  const pollMs = positiveNumber(args.pollSeconds, DEFAULT_POLL_SECONDS, "--pollSeconds") * 1000;
  const endpoint = ENDPOINTS[`${kind}-result`];
  const urlPath = `${endpoint.path}/${encodeURIComponent(requestId)}`;
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const parsed = await callApi(apiBaseUrl, apiKey, endpoint, urlPath, null);
      if (!IN_PROGRESS.has(parsed?.data?.status)) return parsed;
    } catch (err) {
      const transient = !(err instanceof ApiError) || /^HTTP 5\d\d/.test(err.message);
      if (!transient) throw err;
      process.stderr.write(`poll failed, will retry: ${String(err.message || err).split("\n")[0]}\n`);
    }
    if (Date.now() + pollMs > deadline) return null;
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}

function exitForGenerationState(parsed) {
  const state = parsed?.data;
  if (state?.status === "failed") {
    process.stderr.write(`Generation failed: ${state.error || "unknown error"}\n`);
    process.exit(1);
  }
  if (state?.status === "unknown") {
    process.stderr.write(`Generation outcome unknown, it may have been charged. Do not resubmit before checking the bill. ${state.error || ""}\n`);
    process.exit(1);
  }
}

async function runGeneration(apiBaseUrl, apiKey, endpoint, payload, args) {
  const kind = endpoint.generate;
  await attachGenerationFiles(apiBaseUrl, kind, payload, args);
  const requestId = typeof args.requestId === "string" ? args.requestId : `xy_${randomUUID().replaceAll("-", "")}`;
  // Written before the call, so a lost response can be recovered without a second charge.
  process.stderr.write(`requestId=${requestId}\n`);
  const submitted = await callApi(apiBaseUrl, apiKey, endpoint, endpoint.path, payload, { "Idempotency-Key": requestId });
  await finishGeneration(apiBaseUrl, apiKey, kind, requestId, submitted, args);
}

async function finishGeneration(apiBaseUrl, apiKey, kind, requestId, current, args) {
  let parsed = current;
  if (args.wait && (!parsed || IN_PROGRESS.has(parsed?.data?.status))) {
    parsed = await waitForResult(apiBaseUrl, apiKey, kind, requestId, args);
    if (!parsed) {
      process.stderr.write(`Timed out waiting. The task is still running and must not be resubmitted. Check it with: ${resultCommand(kind, requestId)}\n`);
      process.exit(EXIT_WAIT_TIMEOUT);
    }
  }
  printResult(parsed);
  exitForGenerationState(parsed);
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help || args.h) { printHelp(); return; }

  const endpointKey = String(args.endpoint || "").trim();
  const endpoint = ENDPOINTS[endpointKey];
  if (!endpoint) {
    process.stderr.write(`Unsupported endpoint "${endpointKey}". Allowed: ${Object.keys(ENDPOINTS).join(", ")}\n`);
    process.exit(2);
  }

  const cfg = readConfig(args.config);
  const apiBaseUrl = normalizeBaseUrl(args.apiBaseUrl || cfg.apiBaseUrl || process.env.XIANGYU_API_BASE_URL || DEFAULT_API_BASE_URL);
  const apiKey = String(args.apiKey || cfg.apiKey || process.env.XIANGYU_API_KEY || "").trim();
  if (!apiBaseUrl) { process.stderr.write("Missing apiBaseUrl\n"); process.exit(2); }
  if (!apiKey) { process.stderr.write("Missing apiKey\n"); process.exit(2); }

  let payload = null;
  if (endpoint.needsPayload) {
    payload = parsePayload(args);
    if (!payload) { process.stderr.write(`endpoint=${endpointKey} requires --payload or --payloadFile\n`); process.exit(2); }
  }

  if (endpointKey === "replica") {
    const payloadProductImageFiles = Array.isArray(payload.productImageFiles)
      ? payload.productImageFiles
      : [];
    const productImageFiles = [
      ...payloadProductImageFiles.map((v) => String(v || "").trim()).filter(Boolean),
      ...collectMultiArgs(args, "productImageFile"),
    ];
    if (productImageFiles.length) {
      const uploadedUrls = [];
      for (const filePath of productImageFiles) {
        uploadedUrls.push(await uploadImageFile(apiBaseUrl, filePath));
      }
      payload.productImageUrls = [
        ...((Array.isArray(payload.productImageUrls) ? payload.productImageUrls : []).map((v) => String(v || "").trim()).filter(Boolean)),
        ...uploadedUrls,
      ];
      delete payload.productImageFiles;
    }
  }

  if (endpoint.generate) {
    await runGeneration(apiBaseUrl, apiKey, endpoint, payload, args);
    return;
  }

  if (endpoint.needsRequestId) {
    const requestId = typeof args.requestId === "string" ? args.requestId.trim() : "";
    if (!requestId) { process.stderr.write(`endpoint=${endpointKey} requires --requestId\n`); process.exit(2); }
    const kind = endpoint.scope;
    if (args.wait) {
      await finishGeneration(apiBaseUrl, apiKey, kind, requestId, null, args);
      return;
    }
    const parsed = await callApi(apiBaseUrl, apiKey, endpoint, `${endpoint.path}/${encodeURIComponent(requestId)}`, null);
    await finishGeneration(apiBaseUrl, apiKey, kind, requestId, parsed, args);
    return;
  }

  printResult(await callApi(apiBaseUrl, apiKey, endpoint, endpoint.path, payload));
}

main().catch(err => {
  process.stderr.write((err instanceof ApiError ? err.message : String(err?.stack || err)) + "\n");
  process.exit(1);
});
