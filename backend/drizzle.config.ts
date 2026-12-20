import type { Config } from "drizzle-kit";

export default {
  schema: "./src/database/schema.ts",
  out: "./migrations",
  dialect: "sqlite",
} satisfies Config;
