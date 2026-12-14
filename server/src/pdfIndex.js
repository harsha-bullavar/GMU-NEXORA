import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// Optional local indexing. No database credentials or file paths go to the
// parser. Metadata search continues to work if parsing fails or times out.
const parser = fileURLToPath(new URL("../node_modules/pdf-parse/lib", import.meta.url));
const helper = fileURLToPath(new URL("../node_modules/node-ensure", import.meta.url));
const program = `
  const chunks = [];
  process.stdin.on("data", chunk => chunks.push(chunk));
  process.stdin.on("end", async () => {
    const parse = require(process.argv[1] + "/pdf-parse.js");
    const result = await parse(Buffer.concat(chunks), { max: 10 });
    process.stdout.write(JSON.stringify(result.text.slice(0, 40000)));
  });
`;
let running = 0;
export async function indexPdf(file, enabled = process.env.ENABLE_PDF_INDEXING === "true") {
  if (!enabled || !file || file.mimetype !== "application/pdf" ||
      !/\.pdf$/i.test(file.filename) || file.size > 5 * 1024 * 1024 || running >= 2) return null;
  running++;
  try {
    const bytes = await readFile(file.path);
    if (bytes.subarray(0, 5).toString() !== "%PDF-") return null;
    return await new Promise(resolve => {
      const child = execFile(process.execPath, [
        "--permission", "--allow-fs-read=" + parser, "--allow-fs-read=" + helper, "--max-old-space-size=96", "-e", program, parser,
      ], { windowsHide: true, env: {}, timeout: 5000, maxBuffer: 256 * 1024 }, (err, stdout) => {
        if (err) return resolve(null);
        try { resolve(JSON.parse(stdout).replaceAll("\0", "").trim() || null); }
        catch { resolve(null); }
      });
      child.stdin.on("error", () => resolve(null));
      child.stdin.end(bytes);
    });
  } catch {
    return null;
  } finally {
    running--;
  }
}
