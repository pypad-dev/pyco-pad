// Runs once before the tests: the scripts a question page loads are built from src/host/ (scripts/build-host-scripts.mjs), and several tests read the built files in public/.
// @ts-ignore (a plain .mjs script)
import { buildHostScripts } from '../scripts/build-host-scripts.mjs';

export default async function setup() {
  await buildHostScripts();
}
