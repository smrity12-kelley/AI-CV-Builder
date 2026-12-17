import "dotenv/config";
import pg from "pg";
import { createPoolConfig } from "./src/db.js";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE CHECK FAILED: DATABASE_URL is not configured.");
  process.exit(1);
}

const pool = new pg.Pool(createPoolConfig(process.env));

try {
  const info = await pool.query(
    "SELECT current_database() AS database_name, current_user AS database_user, current_schema() AS current_schema"
  );

  const tables = await pool.query(
    "SELECT table_schema, table_name FROM information_schema.tables WHERE table_type = $1 AND table_schema NOT IN ($2, $3) ORDER BY table_schema, table_name",
    ["BASE TABLE", "pg_catalog", "information_schema"]
  );

  console.log("\nDATABASE CONNECTION:");
  console.table(info.rows);

  console.log("\nAVAILABLE TABLES:");
  console.table(tables.rows);
} catch (error) {
  console.error("DATABASE CHECK FAILED:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
