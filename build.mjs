// Builds Client Mind: compiles Tailwind v4 from src/ and inlines CSS + JS into one HTML file.
//   npm install && npm run build
//
// Two outputs:
//   client-mind-poc.html  Offline demo. Saves in the browser (localStorage). Always built.
//   dist/index.html       The hosted app. Built only when SUPABASE_URL and
//                         SUPABASE_PUBLISHABLE_KEY are set; it signs staff in and saves to Supabase.
// On Vercel (VERCEL=1) the build fails if those two variables are missing, so a
// browser-only copy is never published by mistake.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const local = path.join(dir, "node_modules");
const NM = process.env.TW_NODE_MODULES || (fs.existsSync(path.join(local, "@tailwindcss/node")) ? local : "/Users/zhwatts/Documents/_DEV/_LBC/SmartyColor/node_modules");
const imp = p => import(pathToFileURL(path.join(NM, p)).href);
const { compile, optimize } = await imp("@tailwindcss/node/dist/index.mjs");
const { Scanner } = await imp("@tailwindcss/oxide/index.js");

const read = f => fs.readFileSync(path.join(dir, f), "utf8");
const css = read("src/app.css"), html = read("src/index.html");
const js = read("src/data.js") + "\n" + read("src/app.js") + "\n" + read("src/cloud.js");

const compiler = await compile(css, { base: path.dirname(NM), onDependency() {} });
const candidates = new Scanner({}).scanFiles([
  { content: html, extension: "html" },
  { content: js, extension: "js" },
]);
let out = compiler.build(candidates);
try { out = optimize(out, { minify: true }).code; } catch (e) { console.warn("CSS not minified:", e.message); }

const mark = "data:image/svg+xml;base64," + Buffer.from(read("src/lbc-mark.svg")).toString("base64");
const page = prefix => html.replace("/*__CSS__*/", () => out).replace("/*__JS__*/", () => prefix + js).replaceAll("__LBC_MARK__", mark);

fs.writeFileSync(path.join(dir, "client-mind-poc.html"), page(""));
console.log("client-mind-poc.html written (offline demo, saves in the browser)");

// Accepts the names Vercel's Supabase integration creates, as well as our own. Never reads a secret key.
const env = (...names) => (names.map(n => process.env[n]).find(v => v && v.trim()) || "").trim();
const url = env("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL").replace(/\/$/, "");
const key = env("SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY");
if (url && key) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) throw new Error("SUPABASE_URL should look like https://<project-ref>.supabase.co");
  const claims = (() => { try { return Buffer.from(key.split(".")[1] || "", "base64").toString(); } catch (e) { return ""; } })();
  if (/^sb_secret_/.test(key) || /service_role/.test(claims)) throw new Error("SUPABASE_PUBLISHABLE_KEY is a secret key. Use the publishable key; secret keys must never reach the browser.");
  const sdk = fs.readFileSync(path.join(local, "@supabase/supabase-js/dist/umd/supabase.js"), "utf8").replace(/<\/script/gi, "<\\/script");
  const doc = page(sdk + `\nwindow.CM_CONFIG=${JSON.stringify({ url, key })};\n`);
  fs.mkdirSync(path.join(dir, "dist"), { recursive: true });
  fs.writeFileSync(path.join(dir, "dist/index.html"), doc);
  console.log(`dist/index.html written (hosted app, Supabase ${url}): ${(doc.length / 1024).toFixed(0)} KB`);
} else if (process.env.VERCEL) {
  throw new Error("Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in the Vercel project's environment variables.");
} else {
  console.log("dist/index.html skipped: set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to build the hosted app");
}
