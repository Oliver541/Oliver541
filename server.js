const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const OWNER = process.env.GITHUB_OWNER || "Oliver541";
const REPO = process.env.GITHUB_REPO || "Oliver541";
const BRANCH = process.env.GITHUB_BRANCH || "main";
const CONTENT_PATH = process.env.CONTENT_PATH || "data/site.json";
const SESSION_SECRET = process.env.SESSION_SECRET || "";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || "";

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false });
const writeLimiter = rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

function sign(value) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(value).digest("hex");
}
function safeEqual(a, b) {
  const aa = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function setSession(res) {
  const payload = String(Date.now() + 8 * 60 * 60 * 1000);
  const token = payload + "." + sign(payload);
  res.cookie("nexora_admin", token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", maxAge: 8 * 60 * 60 * 1000, path: "/" });
}
function isAdmin(req) {
  if (!SESSION_SECRET) return false;
  const raw = req.headers.cookie || "";
  const match = raw.match(/(?:^|; )nexora_admin=([^;]+)/);
  if (!match) return false;
  const token = decodeURIComponent(match[1]);
  const parts = token.split(".");
  if (parts.length !== 2 || !/^\d+$/.test(parts[0])) return false;
  const expiry = Number(parts[0]);
  return expiry > Date.now() && expiry < Date.now() + 8 * 60 * 60 * 1000 + 60000 && safeEqual(parts[1], sign(parts[0]));
}
function requireAdmin(req, res, next) {
  if (!isAdmin(req)) return res.status(401).json({ error: "Prijava je istekla. Prijavi se ponovo." });
  next();
}
async function githubRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Accept": "application/vnd.github+json",
      "Authorization": "Bearer " + GITHUB_TOKEN,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || "GitHub API request failed (" + response.status + ")");
  return body;
}
async function getContent() {
  if (!GITHUB_TOKEN) return require("./data/site.json");
  try {
    const data = await githubRequest("https://api.github.com/repos/" + OWNER + "/" + REPO + "/contents/" + CONTENT_PATH + "?ref=" + encodeURIComponent(BRANCH));
    return JSON.parse(Buffer.from(data.content.replace(/\n/g, ""), "base64").toString("utf8"));
  } catch (error) {
    console.error("Content read failed:", error.message);
    return require("./data/site.json");
  }
}
app.get("/api/content", async (req, res) => {
  try { res.set("Cache-Control", "no-store"); res.json(await getContent()); }
  catch (error) { res.status(500).json({ error: "Sadržaj trenutno nije dostupan." }); }
});
app.get("/api/admin/status", (req, res) => {
  res.json({ configured: Boolean(ADMIN_PASSWORD && SESSION_SECRET && GITHUB_TOKEN), authenticated: isAdmin(req) });
});
app.post("/api/admin/login", loginLimiter, (req, res) => {
  if (!ADMIN_PASSWORD || !SESSION_SECRET || !GITHUB_TOKEN) {
    return res.status(503).json({ error: "Administracija još nije podešena. Potrebni su ADMIN_PASSWORD, SESSION_SECRET i GITHUB_TOKEN u Render podešavanjima." });
  }
  if (!safeEqual(req.body && req.body.password || "", ADMIN_PASSWORD)) return res.status(401).json({ error: "Pogrešna lozinka." });
  setSession(res);
  res.json({ ok: true });
});
app.post("/api/admin/logout", (req, res) => {
  res.clearCookie("nexora_admin", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/" });
  res.json({ ok: true });
});
app.put("/api/admin/content", writeLimiter, requireAdmin, async (req, res) => {
  if (!GITHUB_TOKEN) return res.status(503).json({ error: "Nedostaje GITHUB_TOKEN." });
  const content = req.body;
  if (!content || typeof content !== "object" || Array.isArray(content)) return res.status(400).json({ error: "Neispravan sadržaj." });
  const encoded = Buffer.from(JSON.stringify(content, null, 2) + "\n").toString("base64");
  try {
    let sha;
    try {
      const current = await githubRequest("https://api.github.com/repos/" + OWNER + "/" + REPO + "/contents/" + CONTENT_PATH + "?ref=" + encodeURIComponent(BRANCH));
      sha = current.sha;
    } catch (error) {
      if (!String(error.message).includes("Not Found")) throw error;
    }
    await githubRequest("https://api.github.com/repos/" + OWNER + "/" + REPO + "/contents/" + CONTENT_PATH, {
      method: "PUT",
      body: JSON.stringify({ message: "Update NEXORA website content", content: encoded, branch: BRANCH, ...(sha ? { sha } : {}) })
    });
    res.json({ ok: true, message: "Izmene su sačuvane u GitHub-u. Sajt će prikazati novi sadržaj." });
  } catch (error) {
    console.error("Content save failed:", error.message);
    res.status(502).json({ error: "Čuvanje nije uspelo: " + error.message });
  }
});
app.get("/health", (req, res) => res.json({ ok: true, app: "nexora-website" }));
app.get("/admin", (req, res) => res.sendFile(path.join(__dirname, "public", "admin.html")));
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, () => console.log("NEXORA website listening on " + PORT));