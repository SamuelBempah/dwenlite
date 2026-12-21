// MCP (Model Context Protocol) client for Dwenlite Cogni: connects to remote MCP servers (Streamable HTTP) that the owner added, so the assistant can use their tools.
// Servers on the owner's own computer (the Claude Desktop style mcp.json) are run by the helper on that computer instead.
const dns = require("dns").promises;
const net = require("net");
let axios; try { axios = require("axios"); } catch (e) { axios = null; } // (the main file can hand in its own)
const setAxios = (a) => { axios = a; };

const PROTOCOL = "2025-06-18";
const clip = (s, n) => { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n) + "..." : s; };

// A remote server must be a public https address: never this machine's own network, never the cloud's metadata service.
function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const x = ip.toLowerCase();
  return x === "::1" || x === "::" || x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe80") || x.startsWith("::ffff:127.") || x.startsWith("::ffff:10.") || x.startsWith("::ffff:192.168.") || x.startsWith("::ffff:169.254.");
}
async function safeUrl(raw) {
  let u; try { u = new URL(String(raw)); } catch { throw new Error("That is not a web address."); }
  if (process.env.DW_MCP_TEST_LOCAL === "1" && u.protocol === "http:" && u.hostname === "127.0.0.1") return u.toString(); // (only the automated tests set this)
  if (u.protocol !== "https:") throw new Error("An MCP server address must start with https://");
  if (u.username || u.password) throw new Error("Do not put a username or password in the address; use the token box.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host)) { if (privateIp(host)) throw new Error("That address is on a private network."); return u.toString(); }
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new Error("That address is on a private network.");
  const addrs = await dns.lookup(host, { all: true }).catch(() => { throw new Error("That address could not be found."); });
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) throw new Error("That address is on a private network.");
  return u.toString();
}

function parseBody(data, ctype, id) { // the answer is plain JSON, or a stream of events holding the JSON answer
  const text = typeof data === "string" ? data : JSON.stringify(data || "");
  if (/text\/event-stream/i.test(ctype || "") || /^\s*(event|data):/m.test(text) && !/^\s*[{\[]/.test(text)) {
    let last = null;
    for (const block of text.split(/\r?\n\r?\n/)) {
      const d = block.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
      if (!d) continue;
      try { const j = JSON.parse(d); if (j && (j.id === id || (id == null && j.result))) return j; last = j; } catch { /* next */ }
    }
    return last;
  }
  try { return JSON.parse(text); } catch { return null; }
}

async function post(server, body, session, id) {
  const headers = { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": PROTOCOL };
  if (server.token) headers[server.header && /^[\w-]{1,40}$/.test(server.header) ? server.header : "Authorization"] = (server.header && !/^authorization$/i.test(server.header) ? "" : "Bearer ") + server.token;
  if (session) headers["Mcp-Session-Id"] = session;
  const r = await axios.post(server.url, body, { headers, timeout: 30000, responseType: "text", transformResponse: (x) => x, maxContentLength: 6e6, maxRedirects: 0, validateStatus: () => true });
  if (r.status === 401 || r.status === 403) throw new Error("The server refused the token (it may be wrong or expired).");
  if (r.status === 404 && session) throw new Error("The server forgot the session.");
  if (r.status >= 400) throw new Error(`The server answered ${r.status}.`);
  return { json: id == null ? null : parseBody(r.data, r.headers["content-type"], id), session: r.headers["mcp-session-id"] || session };
}

async function connect(server) {
  const url = await safeUrl(server.url); const srv = { ...server, url };
  const init = await post(srv, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: "dwenlite-cogni", version: "1.0.0" } } }, "", 1);
  if (!init.json || init.json.error) throw new Error(`The server did not start properly${init.json && init.json.error ? ": " + clip(init.json.error.message, 120) : "."}`);
  await post(srv, { jsonrpc: "2.0", method: "notifications/initialized" }, init.session, null).catch(() => {});
  let n = 1;
  const call = async (method, params) => {
    const r = await post(srv, { jsonrpc: "2.0", id: ++n, method, params }, init.session, n);
    if (!r.json) throw new Error("The server sent an answer that could not be read.");
    if (r.json.error) throw new Error(clip(r.json.error.message || "The server returned an error.", 300));
    return r.json.result || {};
  };
  return { call, info: init.json.result || {}, close: () => post(srv, { jsonrpc: "2.0", id: 0, method: "ping" }, init.session, null).catch(() => {}) };
}

const memo = new Map(); // server id -> { at, tools }
async function listTools(server, fresh) {
  const k = server.url + "|" + (server.token ? "t" : "");
  const hit = memo.get(k); if (!fresh && hit && Date.now() - hit.at < 5 * 60000) return hit.tools;
  const c = await connect(server); let tools = []; let cursor;
  for (let i = 0; i < 5; i++) { const r = await c.call("tools/list", cursor ? { cursor } : {}); tools = tools.concat(r.tools || []); cursor = r.nextCursor; if (!cursor) break; }
  tools = tools.slice(0, 200).map((t) => ({ name: String(t.name), description: clip(t.description || "", 400), inputSchema: t.inputSchema || { type: "object" } }));
  memo.set(k, { at: Date.now(), tools }); return tools;
}

function flatten(result) { // what a tool returned, as text
  if (!result) return "(no answer)";
  const parts = [];
  for (const c of result.content || []) {
    if (c.type === "text") parts.push(c.text);
    else if (c.type === "image") parts.push(`[an image (${c.mimeType || "image"}) was returned]`);
    else if (c.type === "resource" && c.resource) parts.push(c.resource.text ? `${c.resource.uri || "resource"}:\n${c.resource.text}` : `[resource ${c.resource.uri || ""}]`);
    else if (c.type === "resource_link") parts.push(`[link ${c.uri || ""}]`);
  }
  if (!parts.length && result.structuredContent) parts.push(JSON.stringify(result.structuredContent));
  const t = clip(parts.join("\n"), 12000);
  return result.isError ? `The tool reported an error: ${t}` : t || "(empty answer)";
}
async function callTool(server, name, args) {
  const c = await connect(server);
  return flatten(await c.call("tools/call", { name: String(name).slice(0, 120), arguments: args && typeof args === "object" ? args : {} }));
}

// ---- the owner's list of servers (kept in homeMcp/<uid>); the token never goes back to the phone ----
const MAX_SERVERS = 12;
const clean = (s) => ({ id: String(s.id), name: String(s.name), url: String(s.url), header: s.header || "", token: s.token || "", enabled: s.enabled !== false });
async function getServers(db, uid) { const d = await db.collection("homeMcp").doc(uid).get(); return d.exists && Array.isArray(d.data().servers) ? d.data().servers.map(clean) : []; }
const view = (s) => ({ id: s.id, name: s.name, url: s.url, enabled: s.enabled, hasToken: !!s.token, header: s.header || "" });
async function saveServer(db, uid, b) {
  const name = String(b.name || "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
  if (!name) throw new Error("Give the server a short name.");
  const url = await safeUrl(b.url);
  const list = await getServers(db, uid);
  const id = b.id && list.some((s) => s.id === b.id) ? b.id : "s" + Date.now().toString(36);
  const old = list.find((s) => s.id === id);
  if (!old && list.length >= MAX_SERVERS) throw new Error(`You can connect up to ${MAX_SERVERS} servers.`);
  if (list.some((s) => s.name === name && s.id !== id)) throw new Error("You already have a server with that name.");
  const header = b.header ? String(b.header).slice(0, 40) : "";
  if (header && !/^[\w-]+$/.test(header)) throw new Error("The header name is not valid.");
  const token = b.token === undefined ? (old ? old.token : "") : String(b.token).slice(0, 2000);
  const next = list.filter((s) => s.id !== id).concat({ id, name, url, header, token, enabled: b.enabled !== false });
  await db.collection("homeMcp").doc(uid).set({ servers: next, at: Date.now() });
  return { id, name };
}
async function deleteServer(db, uid, id) { const list = await getServers(db, uid); await db.collection("homeMcp").doc(uid).set({ servers: list.filter((s) => s.id !== id), at: Date.now() }); }

// the one tool the assistant uses: list servers, list a server's tools, call one
async function run(db, uid, a) {
  const action = String(a.action || "servers");
  const all = (await getServers(db, uid)).filter((s) => s.enabled);
  if (action === "servers") return all.length ? all.map((s) => `- ${s.name}`).join("\n") + "\nUse action tools with server=<name> to see what a server can do." : "No MCP servers are connected. The owner adds them in Cogni: menu, Connections (MCP).";
  const s = all.find((x) => x.name === String(a.server || "").toLowerCase());
  if (!s) return `There is no connected server called "${a.server || ""}". Connected: ${all.map((x) => x.name).join(", ") || "none"}.`;
  if (action === "tools") {
    const tools = await listTools(s, a.refresh === true);
    const q = String(a.query || "").toLowerCase().trim();
    const shown = (q ? tools.filter((t) => (t.name + " " + t.description).toLowerCase().includes(q)) : tools).slice(0, 60);
    return `${s.name} has ${tools.length} tools${q ? ` (${shown.length} match "${q}")` : ""}:\n` + shown.map((t) => `- ${t.name}: ${t.description}\n  inputs: ${clip(JSON.stringify((t.inputSchema && t.inputSchema.properties) ? Object.fromEntries(Object.entries(t.inputSchema.properties).map(([k, v]) => [k, (v && v.type) || "any"])) : {}), 300)}${t.inputSchema && Array.isArray(t.inputSchema.required) && t.inputSchema.required.length ? ` required: ${t.inputSchema.required.join(", ")}` : ""}`).join("\n");
  }
  if (action === "call") {
    if (!a.tool) return "Say which tool to call (tool=...). Use action tools first to see the names.";
    return await callTool(s, a.tool, a.args);
  }
  return "Unknown action. Use servers, tools or call.";
}

module.exports = { setAxios, run, listTools, callTool, getServers, saveServer, deleteServer, view, safeUrl, privateIp, parseBody, flatten };
