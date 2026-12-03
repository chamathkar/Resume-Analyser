import { createApp } from "./app.js";
import { connectDatabase } from "./config/db.js";
import { loadConfig } from "./config/env.js";

async function start() {
  const config = loadConfig();
  await connectDatabase(config.mongodbUri);
  const app = createApp({ config });

  app.listen(config.port, () => {
    console.log(`Express backend listening on port ${config.port}`);
  });
}

start().catch((err) => {
  console.error("Failed to start Express backend:", err.message);
  process.exit(1);
});
