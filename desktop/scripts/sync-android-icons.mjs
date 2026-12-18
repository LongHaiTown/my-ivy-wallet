import fs from "node:fs";
import path from "node:path";

const drawableDir = path.resolve(
  import.meta.dirname,
  "../../shared/ui/core/src/main/res/drawable"
);
const outFile = path.resolve(import.meta.dirname, "../src/lib/ivyIcons.ts");

const files = fs
  .readdirSync(drawableDir)
  .filter((f) => f.startsWith("ic_custom_") && f.endsWith("_m.xml"))
  .sort();

const icons = {};

for (const file of files) {
  const iconName = file.replace(/^ic_custom_/, "").replace(/_m\.xml$/, "");
  const xml = fs.readFileSync(path.join(drawableDir, file), "utf8");

  const paths = [];
  const pathRegex = /<path\b([\s\S]*?)\/>/g;
  let match;
  while ((match = pathRegex.exec(xml)) !== null) {
    const attrs = match[1];
    // Skip transparent bounding boxes
    if (/android:fillAlpha\s*=\s*"0(\.0+)?"/.test(attrs)) continue;
    if (/android:fillColor\s*=\s*"#00[0-9a-fA-F]{6}"/.test(attrs)) continue;

    const dMatch = attrs.match(/android:pathData\s*=\s*"([^"]+)"/);
    if (!dMatch) continue;
    const d = dMatch[1].replace(/\s+/g, " ").trim();
    // Skip full-canvas 48x48 background rect if it slipped through
    if (d === "M0,0h48v48h-48z" || d === "M0,0H48V48H0Z") continue;

    paths.push(d);
  }

  if (paths.length > 0) {
    icons[iconName] = paths;
  }
}

const ts = `// Auto-generated from Android shared/ui/core/src/main/res/drawable/ic_custom_*_m.xml
// Do not edit manually. Run: node scripts/sync-android-icons.mjs

export const IVY_ICON_PATHS: Record<string, string[]> = ${JSON.stringify(icons, null, 2)};

export const IVY_ICON_NAMES = Object.keys(IVY_ICON_PATHS).sort();
`;

fs.writeFileSync(outFile, ts, "utf8");
console.log(`Generated ${Object.keys(icons).length} Android Ivy icons -> ${outFile}`);
