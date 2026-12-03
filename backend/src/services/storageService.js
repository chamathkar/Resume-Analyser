import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export function createLocalStorageService(baseDir) {
  const resolvedBase = path.resolve(baseDir);

  function resolveSafePath(storageKey) {
    const cleanKey = String(storageKey).replace(/\\/g, "/");
    const target = path.resolve(resolvedBase, cleanKey);
    if (!target.startsWith(resolvedBase + path.sep) && target !== resolvedBase) {
      throw new Error("Invalid storage key path.");
    }
    return target;
  }

  return {
    async saveResume(userId, fileType, buffer) {
      await fs.mkdir(resolvedBase, { recursive: true });
      const safeExt = fileType === "docx" ? "docx" : "pdf";
      const key = `${String(userId)}/${crypto.randomUUID()}.${safeExt}`;
      const fullPath = resolveSafePath(key);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, buffer);
      return key;
    },

    async deleteResume(storageKey) {
      if (!storageKey) return;
      const fullPath = resolveSafePath(storageKey);
      try {
        await fs.unlink(fullPath);
      } catch (err) {
        if (err && err.code !== "ENOENT") {
          throw err;
        }
      }
    },
  };
}
