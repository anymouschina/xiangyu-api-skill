#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";

const __dirname = path.dirname(new URL(import.meta.url).pathname);
const skillRoot = path.resolve(__dirname, "..");
const defaultConfigPath = path.join(skillRoot, "config.json");

const ENDPOINTS = {
  replica: { method: "POST", path: "/api/public/replica/item-detail", needsPayload: true, scope: "replica" },
};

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
      "  --endpoint <replica>",
      "  --payload '<json>'   |  --payloadFile <path>",
      "  --productImageFile <path>     repeatable, uploads local product image before replica",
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
  const apiBaseUrl = normalizeBaseUrl(args.apiBaseUrl || cfg.apiBaseUrl || process.env.XIANGYU_API_BASE_URL || "");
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

  const url = `${apiBaseUrl}${endpoint.path}`;
  const headers = { Authorization: `Bearer ${apiKey}` };
  if (payload !== null) headers["Content-Type"] = "application/json";

  const resp = await fetch(url, {
    method: endpoint.method,
    headers,
    body: payload !== null ? JSON.stringify(payload) : undefined,
  });
  const text = await resp.text();
  let parsed;
  try { parsed = text.trim() ? JSON.parse(text) : null; } catch { parsed = text; }

  if (!resp.ok) {
    process.stderr.write(`HTTP ${resp.status} ${resp.statusText}\n`);
    process.stderr.write((typeof parsed === "string" ? parsed : JSON.stringify(parsed)) + "\n");
    process.exit(1);
  }
  if (parsed && typeof parsed === "object" && parsed.code !== undefined && parsed.code !== 200) {
    process.stderr.write(`API error code=${parsed.code} msg=${parsed.msg || ""}\n`);
    process.exit(1);
  }

  process.stdout.write((typeof parsed === "string" ? parsed : JSON.stringify(parsed, null, 2)) + "\n");
}

main().catch(err => {
  process.stderr.write(String(err?.stack || err) + "\n");
  process.exit(1);
});
