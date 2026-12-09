import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendVectorsDir = path.resolve(__dirname, '../../backend/tests/vectors');
const legacyServerVectorsDir = path.resolve(__dirname, '../../server/tests/vectors');
const serverVectorsDir = fs.existsSync(backendVectorsDir) ? backendVectorsDir : legacyServerVectorsDir;
const clientVectorsDir = path.resolve(__dirname, '../tests/vectors');

fs.mkdirSync(clientVectorsDir, { recursive: true });

if (!fs.existsSync(serverVectorsDir)) {
  console.log(
    '[sync:vectors] ../server/tests/vectors not found; keeping existing frontend/tests/vectors fixtures.'
  );
  process.exit(0);
}

for (const file of fs.readdirSync(serverVectorsDir)) {
  if (file.endsWith('.json')) {
    fs.copyFileSync(path.join(serverVectorsDir, file), path.join(clientVectorsDir, file));
    console.log(`[sync:vectors] synced ${file}`);
  }
}
