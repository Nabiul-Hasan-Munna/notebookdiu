import {
  createImagePerceptualHash,
  calculateSimHashSimilarity
} from "../services/fingerprint.service.js";

const image = process.argv[2];

if (!image) {
  console.error("Image path required");
  process.exit(1);
}

const hash = await createImagePerceptualHash(image);

console.log("Image pHash:", hash);
console.log("Hash length:", hash.length);
console.log(
  "Self similarity:",
  calculateSimHashSimilarity(hash, hash) + "%"
);
