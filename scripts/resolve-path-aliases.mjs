/**
 * Post-build step: rewrites the "@/..." alias (tsconfig "@/*" -> "src/*") in a
 * package's dist/ to relative paths, since neither tsc nor swc does and Node
 * can't resolve the alias. Relies on src/ building to the root of dist/.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ALIAS_IMPORT = /(["'])@\/([^"']+)\1/g;
const BUILD_FILE = /\.(js|d\.ts|map)$/;

const [packageDir] = process.argv.slice(2);

if (!packageDir) {
  throw new Error("Usage: bun scripts/resolve-path-aliases.mjs <package-dir>");
}

const distDir = path.resolve(packageDir, "dist");

const toRelativeSpecifier = (fromFile, aliasPath) => {
  const relative = path.posix.relative(
    path.posix.dirname(fromFile),
    path.posix.join(distDir, aliasPath),
  );
  return relative.startsWith(".") ? relative : `./${relative}`;
};

const rewriteFile = async (file) => {
  const contents = await readFile(file, "utf8");
  const updated = contents.replace(
    ALIAS_IMPORT,
    (_match, quote, aliasPath) =>
      `${quote}${toRelativeSpecifier(file, aliasPath)}${quote}`,
  );
  if (updated !== contents) {
    await writeFile(file, updated, "utf8");
  }
};

const entries = await readdir(distDir, {
  recursive: true,
  withFileTypes: true,
});
await Promise.all(
  entries
    .filter((entry) => entry.isFile() && BUILD_FILE.test(entry.name))
    .map((entry) => rewriteFile(path.join(entry.parentPath, entry.name))),
);
