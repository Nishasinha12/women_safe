import { config } from "dotenv";
import { resolve } from "path";

// Load .env BEFORE any other imports
config({ path: resolve(process.cwd(), ".env") });

// Dynamic imports to ensure dotenv is loaded before any modules that read process.env
async function startServer() {
  const { default: app } = await import("./app.js");
  const { logger } = await import("./lib/logger.js");

  const rawPort = process.env["PORT"];

  if (!rawPort) {
    throw new Error(
      "PORT environment variable is required but was not provided.",
    );
  }

  const port = Number(rawPort);

  if (Number.isNaN(port) || port <= 0) {
    throw new Error(`Invalid PORT value: "${rawPort}"`);
  }

  app.listen(
    {
      port,
      host: "0.0.0.0",
    },
    (err) => {
      if (err) {
        logger.error({ err }, "Error listening on port");
        process.exit(1);
      }

      logger.info({ port }, "Server listening");
    },
  );
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
