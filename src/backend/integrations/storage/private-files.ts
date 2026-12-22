import { randomUUID } from "node:crypto";
import {
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

// Files outside the web root. Nothing here has a public address: callers check
// access first and then stream the bytes. Keys are random, so a name typed by
// a user never becomes part of a path.
const root = () =>
  path.resolve(
    /*turbopackIgnore: true*/ process.cwd(),
    process.env.STORAGE_DIR || "storage",
  );

function locate(key: string) {
  if (!/^[a-z]+\/[0-9a-f-]{36}$/.test(key))
    throw new RangeError("Invalid storage key");
  return path.join(root(), key);
}

export async function saveFile(folder: string, bytes: Uint8Array) {
  const key = `${folder}/${randomUUID()}`;
  const file = locate(key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes, { flag: "wx", mode: 0o600 });
  return key;
}

export const readStoredFile = (key: string) => readFile(locate(key));
export const deleteFile = (key: string) => rm(locate(key), { force: true });
export const storedFileExists = (key: string) =>
  stat(locate(key)).then(
    (file) => file.isFile(),
    () => false,
  );

/** Deletes files in the folder that are not in keep and older than the age. */
export async function sweepFiles(
  folder: string,
  keep: ReadonlySet<string>,
  olderThanMs: number,
) {
  const names = await readdir(path.join(root(), folder)).catch(() => []);
  for (const name of names) {
    // Leave anything this module did not write.
    if (keep.has(name) || !/^[0-9a-f-]{36}$/.test(name)) continue;
    const file = locate(`${folder}/${name}`);
    if (Date.now() - (await stat(file)).mtimeMs > olderThanMs)
      await rm(file, { force: true });
  }
}
