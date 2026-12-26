import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { startServer, TOKEN, type TestServer } from "./server.ts";

// Dossier partagé : liste (GET /docs) et photos prises par la tablette (POST /docs/upload).

const docsDir = fs.mkdtempSync(path.join(os.tmpdir(), "companion-list-docs-"));
let server: TestServer;
before(async () => {
  server = await startServer({ env: { DOCS_DIR: docsDir } });
});
after(async () => {
  await server?.stop();
  fs.rmSync(docsDir, { recursive: true, force: true });
});
beforeEach(() => {
  for (const name of fs.readdirSync(docsDir)) fs.rmSync(path.join(docsDir, name), { recursive: true, force: true });
});

const upload = async (content: string, type = "image/jpeg") => {
  const form = new FormData();
  form.append("photo", new Blob([content], { type }), "photo");
  const res = await fetch(`${server.url}/docs/upload`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}` }, body: form });
  assert.equal(res.status, 200);
  return ((await res.json()) as { path: string }).path;
};
const names = async () => {
  const { status, json } = await server.call("GET", "/docs");
  assert.equal(status, 200);
  return json.entries.map((e: any) => e.name);
};

describe("liste du dossier partagé", () => {
  it("dossiers d'abord, puis fichiers du plus récent au plus ancien, sans les fichiers cachés", async () => {
    fs.mkdirSync(path.join(docsDir, "Cours"));
    for (const [name, age] of [
      ["ancien.pdf", 200],
      ["recent.txt", 100],
      [".cache", 0],
    ] as const) {
      fs.writeFileSync(path.join(docsDir, name), "x");
      const at = Date.now() / 1000 - age;
      fs.utimesSync(path.join(docsDir, name), at, at);
    }
    assert.deepEqual(await names(), ["Cours", "recent.txt", "ancien.pdf"]);
  });

  // Un lien symbolique demande un droit d'administrateur sous Windows.
  it("un lien cassé est ignoré, le reste de la liste s'affiche", { skip: process.platform === "win32" }, async () => {
    fs.writeFileSync(path.join(docsDir, "notes.txt"), "x");
    fs.symlinkSync(path.join(docsDir, "disque-debranche"), path.join(docsDir, "lien.pdf"));
    assert.deepEqual(await names(), ["notes.txt"]);
  });

  it("refuse un dossier hors du dossier partagé", async () => {
    assert.equal((await server.call("GET", "/docs?dir=..")).status, 400);
  });
});

describe("photos de la tablette", () => {
  it("des photos prises dans la même seconde sont toutes gardées", async () => {
    const contents = ["un", "deux", "trois", "quatre"];
    const paths = await Promise.all(contents.map((c) => upload(c)));
    assert.equal(new Set(paths).size, 4, paths.join(", "));
    assert.deepEqual(
      paths.map((p) => fs.readFileSync(path.join(docsDir, p), "utf8")),
      contents,
    );
  });

  it("un PNG garde son extension", async () => {
    assert.match(await upload("x", "image/png"), /photo-\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d\.png$/);
  });
});
