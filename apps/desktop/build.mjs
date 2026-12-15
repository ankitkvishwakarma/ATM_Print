import { build } from "esbuild";
await build({
  entryPoints: ["src/main.ts", "src/preload.ts"],
  outdir: "dist",
  outExtension: { ".js": ".cjs" },
  platform: "node",
  target: "node22",
  format: "cjs",
  bundle: true,
  external: ["electron", "pdf-to-printer", "@prisma/client"],
  sourcemap: true
});
