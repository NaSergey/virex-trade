import type { Exercise } from './types';
import { normalize } from '../model/check';

export interface PracticeTest {
  id: string;
  title: string;
  items: Exercise[];
}

type TestKind = 'choice' | 'translate';

export function makePracticeTest(id: string, title: string, kind: TestKind, lines: string): PracticeTest {
  const rows = lines.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!title.trim() || !rows.length) throw new Error('Укажи название и добавь хотя бы одно задание.');

  const items = rows.map((line, index): Exercise => {
    const [prompt, ...answers] = line.split('|').map((value) => value.trim());
    const invalid = () => new Error(`Проверь формат задания №${index + 1}.`);
    if (!prompt || !answers.length || answers.some((value) => !normalize(value))) throw invalid();
    const base = { id: `${id}-${index + 1}`, unit: id };
    if (kind === 'translate') return { ...base, type: 'translate', ru: prompt, answers };
    if (prompt.split('___').length !== 2 || answers.length < 2 || new Set(answers.map(normalize)).size !== answers.length) {
      throw invalid();
    }
    // Rotate the correct answer through the available positions.
    const answer = index % answers.length;
    const offset = (answers.length - answer) % answers.length;
    const options = [...answers.slice(offset), ...answers.slice(0, offset)];
    return { ...base, type: 'choice', q: prompt, options, answer };
  });
  return { id, title: title.trim(), items };
}

export const BUILT_IN_TESTS = [
  makePracticeTest('a1-be-choice', 'A1 · To be · Выбери am, is или are', 'choice', `
I ___ at home. | am | is | are
She ___ my sister. | is | am | are
We ___ ready. | are | am | is
It ___ cold today. | is | are | am
You ___ in my class. | are | am | is
I ___ not tired. | am | are | is
They ___ from Spain. | are | is | am
Ben ___ not at school. | is | am | are
___ you hungry? | Are | Am | Is
___ he your friend? | Is | Are | Am
`),
  makePracticeTest('a1-be-translate', 'A1 · To be · Переведи предложения', 'translate', `
Я дома. | I am at home. | I am home.
Она моя сестра. | She is my sister.
Мы готовы. | We are ready.
Сегодня холодно. | It is cold today. | Today it is cold.
Ты в моём классе. | You are in my class.
Я не устал. | I am not tired.
Они из Испании. | They are from Spain.
Бен не в школе. | Ben is not at school. | Ben is not in school.
Ты голоден? | Are you hungry?
Он твой друг? | Is he your friend?
`),
];
