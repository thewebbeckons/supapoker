import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

export { schema };
export const db = drizzle((env as { DB: D1Database }).DB, { schema });
