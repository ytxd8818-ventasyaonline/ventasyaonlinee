const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const esbuild = require("esbuild");

const pages = ["index.html", "landig.html", "catalogo.html", "paneladmin.html", "panelmadre.html"];
const output = "dist";
const assets = path.join(output, "assets");
fs.mkdirSync(assets, { recursive: true });

for (const file of [...pages, "logo.png"]) {
  fs.copyFileSync(file, path.join(output, file));
}

const browserLibraries = {
  "chart.js": "chart.js/dist/chart.umd.min.js",
  "qrcode.js": "qrcodejs/qrcode.min.js",
  "supabase.js": "@supabase/supabase-js/dist/umd/supabase.js"
};
for (const [file, source] of Object.entries(browserLibraries)) {
  fs.copyFileSync(path.join("node_modules", source), path.join(assets, file));
}

esbuild.buildSync({
  stdin: {
    resolveDir: __dirname,
    contents: 'import { createIcons as render, icons } from "./node_modules/lucide/dist/esm/lucide.js"; export function createIcons() { render({ icons }); }'
  },
  bundle: true,
  minify: true,
  format: "iife",
  globalName: "lucide",
  outfile: path.join(assets, "lucide.js")
});

execFileSync(process.execPath, [
  require.resolve("tailwindcss/lib/cli.js"),
  "--input", "styles.css",
  "--output", path.join(assets, "styles.css"),
  "--minify"
], { stdio: "inherit" });


