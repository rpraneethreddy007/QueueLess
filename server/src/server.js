import app from "./app.js";
import env from "./config/env.js";

// Start the Express HTTP server.
app.listen(env.PORT, () => {
  console.log(`QueueLess API running at http://localhost:${env.PORT}`);
  console.log(`Environment: ${env.NODE_ENV}`);
});
