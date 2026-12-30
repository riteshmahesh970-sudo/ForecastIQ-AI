import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const read = (s) => readFileSync(s, "utf8");
let css = read("style.css"),
  licenses = "";
for (let p of [
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "fflate",
  "@fontsource-variable/inter",
  "@fontsource-variable/manrope",
]) {
  licenses += p + "\n" + read("node_modules/" + p + "/LICENSE") + "\n\n";
}
for (let family of ["Inter", "Manrope"]) {
  let name = family.toLowerCase();
  css +=
    "@font-face{font-family:" +
    family +
    ";font-style:normal;font-weight:100 900;font-display:swap;src:url(data:font/woff2;base64," +
    readFileSync(
      "node_modules/@fontsource-variable/" +
        name +
        "/files/" +
        name +
        "-latin-wght-normal.woff2",
    ).toString("base64") +
    ") format('woff2')}";
}
let js = (
  await build({
    entryPoints: ["App.jsx"],
    bundle: true,
    write: false,
    jsx: "automatic",
    target: "es2022",
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
  })
).outputFiles[0].text;
let doc =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#0e131b"><meta name="description" content="Test a trading strategy, forecast demand and analyze data privately on device."><title>ForecastIQ · Strategy lab</title><style>' +
  css +
  '</style></head><body><div id="root"></div><noscript>Enable JavaScript to run ForecastIQ.</noscript><script>' +
  js.replace(/<\/script/gi, "<\\/script") +
  "</script><!--\n" +
  licenses.replaceAll("--", "- -") +
  "--></body></html>";
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", doc);
console.log("Single-file app", Buffer.byteLength(doc), "bytes");
