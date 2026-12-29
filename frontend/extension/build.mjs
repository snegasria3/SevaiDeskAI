/** Builds the extension into dist-extension, and into a ZIP the web app offers. */
import {
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
  copyFileSync,
  cpSync,
  existsSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { zipSync } from "fflate";
import { build } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const out = join(root, "dist-extension");
const quiet = { configFile: false, logLevel: "warn", publicDir: false };

await build({
  ...quiet,
  root: here,
  base: "./",
  plugins: [react()],
  build: {
    outDir: out,
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: join(here, "panel.html") },
  },
});
// Scripts that run inside pages cannot load other files, so each one is complete in itself.
for (const name of ["page", "bridge", "background"])
  await build({
    ...quiet,
    root: here,
    build: {
      outDir: out,
      emptyOutDir: false,
      lib: {
        entry: join(here, name + ".ts"),
        formats: ["iife"],
        name: "_" + name,
        fileName: () => name + ".js",
      },
    },
  });
for (const name of ["manifest.json", "icon.png"])
  copyFileSync(join(here, name), join(out, name));
// The panel speaks the same languages as the web app.
cpSync(join(root, "public/lang"), join(out, "lang"), { recursive: true });

const files = {};
const add = (folder) => {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) add(path);
    else
      files[relative(out, path).replaceAll("\\", "/")] = new Uint8Array(
        readFileSync(path),
      );
  }
};
add(out);
const site = join(root, "dist");
if (existsSync(site))
  writeFileSync(
    join(site, "sevaidesk-extension.zip"),
    zipSync(files, { level: 9 }),
  );
console.log(`Extension built: ${out}`);
