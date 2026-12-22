import { openPublicFolder } from "../src/backend/integrations/storage/object-store";

// Run once per bucket: pnpm storage:setup
openPublicFolder().then(
  (result) =>
    console.log(
      result === "opened"
        ? "Anyone can now read files under public/. private/ stays closed."
        : "The bucket is already set up.",
    ),
  (error) => {
    console.error("Storage setup failed:", error.message);
    process.exitCode = 1;
  },
);
