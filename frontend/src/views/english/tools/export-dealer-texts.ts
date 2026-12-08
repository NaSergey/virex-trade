import { writeFileSync } from 'node:fs';
import { dealerVoiceCatalog } from '../dealer/audio-catalog';

const target = process.argv[2];
if (!target) throw new Error('Expected output JSON path');
const items = dealerVoiceCatalog();
writeFileSync(target, JSON.stringify(items));
console.log(`${items.length} dealer recordings → ${target}`);
