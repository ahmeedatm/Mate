import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

// Zones de .github/workflows/ci.yml : une PR ne lance que les jobs de sa zone. Un fichier lu par les tests d'un job doit
// donc déclencher ce job, sinon la PR passe au vert et casse master.

const workflow = fs.readFileSync(path.resolve(import.meta.dirname, "../../.github/workflows/ci.yml"), "utf8");
const zones = Object.fromEntries([...workflow.matchAll(/^ +zone (\w+) '(.+)'$/gm)].map((m) => [m[1], new RegExp(m[2])]));
const zonesOf = (file: string) =>
  Object.keys(zones)
    .filter((z) => zones[z].test(file))
    .sort();

describe("zones de la CI", () => {
  for (const [file, expected] of [
    ["backend/src/server.ts", ["backend"]],
    ["backend/package-lock.json", ["backend"]],
    // updates-publish.test.ts, backend-signe.test.ts, maquettes-script.test.ts
    ["scripts/updates-publish.mjs", ["backend"]],
    // templates-concordance.test.ts. Il lit aussi strings.xml, laissé à android : presque chaque PR de l'appli y touche.
    ["app/src/main/kotlin/app/mate/ui/home/TabletTemplates.kt", ["android", "backend"]],
    ["app/src/main/res/values/strings.xml", ["android"]],
    // PrivacyTest.kt, TileIconsTest.kt, TileLogicTest.kt
    ["backend/config/confidentialite.txt", ["android", "backend"]],
    ["backend/config/deck.example.json", ["android", "backend"]],
    ["backend/src/screens.ts", ["android", "backend"]],
    ["app/src/main/kotlin/app/mate/MainActivity.kt", ["android"]],
    ["build.gradle.kts", ["android"]],
    ["settings.gradle.kts", ["android"]],
    ["gradle.properties", ["android"]],
    [".editorconfig", ["android"]],
    ["docs/architecture.md", []],
    ["README.md", []],
  ] as const)
    it(`${file} : ${expected.join(" et ") || "aucun job"}`, () => assert.deepEqual(zonesOf(file), expected));
});
