import { copyFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { extractDocumentText } from "./services/documentExtraction.js";
import { UPLOAD_DIR } from "./middleware/upload.js";

const sourceDir = join(UPLOAD_DIR, "moderation-test");

const testFiles = [
  {
    name: "DIU Knowledge_Sharing_Platform.pdf",
    mime: "application/pdf",
  },
  {
    name: "DIU Knowledge_Sharing_Platform.docx",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  {
    name: "DIU Knowledge Platform Mission-Control Style (1).pptx",
    mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  },
];

const temporaryFiles = [];

try {
  for (const [index, item] of testFiles.entries()) {
    const source = join(sourceDir, item.name);
    const temporaryName = `moderation-test-${process.pid}-${index}${item.name.slice(item.name.lastIndexOf("."))}`;
    const destination = join(UPLOAD_DIR, temporaryName);

    await copyFile(source, destination);
    temporaryFiles.push(destination);

    console.log(`\n===== TESTING ${item.name} =====`);

    try {
      const result = await extractDocumentText({
        originalname: item.name,
        mimetype: item.mime,
        path: destination,
      });

      console.log("STATUS: SUCCESS");
      console.log("FORMAT:", result.format);
      console.log("EXTRACTED CHARACTERS:", result.text.length);
      console.log("TEXT PREVIEW:");
      console.log(result.text.slice(0, 700));
    } catch (error) {
      console.error("STATUS: FAILED");
      console.error("ERROR:", error.message);
    }
  }
} finally {
  for (const file of temporaryFiles) {
    await unlink(file).catch(() => {});
  }

  console.log("\nTemporary test files cleaned up.");
}
