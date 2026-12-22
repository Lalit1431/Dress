import { runClientClone } from "./lib/clone-client-core";

runClientClone(process.argv.slice(2)).catch((err) => {
  console.error(`\n[ERROR] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
