import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PracticeFrame } from '@/views/english/dealer/PracticeFrame';

const practiceDirectory = path.join(process.cwd(), 'src/views/english/dealer/practice');
const readPracticeFile = (file: string) => readFileSync(path.join(practiceDirectory, file), 'utf8');

const practiceDocument = readPracticeFile('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<base target="_blank"><style>' + readPracticeFile('style.css') + '</style>')
  .replace('<script defer src="rules.js"></script>', '')
  .replace('<script defer src="trainer.js"></script>', '')
  .replace('</body>', () => '<script>' + readPracticeFile('rules.js') + '\n' + readPracticeFile('trainer.js') + '</script></body>');

export default function EnglishGamePage() {
  return <PracticeFrame document={practiceDocument} />;
}
