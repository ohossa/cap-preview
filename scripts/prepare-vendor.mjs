import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const files = [
  ["node_modules/three/build/three.module.js", "vendor/three.module.js"],
  ["node_modules/three/examples/jsm/controls/OrbitControls.js", "vendor/controls/OrbitControls.js"],
  ["node_modules/three/examples/jsm/geometries/DecalGeometry.js", "vendor/geometries/DecalGeometry.js"],
  ["node_modules/three/examples/jsm/environments/RoomEnvironment.js", "vendor/environments/RoomEnvironment.js"]
];

for (const [from, to] of files) {
  if (!existsSync(from)) {
    console.error(`Missing ${from}. Run npm install first.`);
    process.exit(1);
  }
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}

console.log("Vendor files copied.");
