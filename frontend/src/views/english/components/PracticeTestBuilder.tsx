'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/shared/ui/Button';
import { makePracticeTest, type PracticeTest } from '../content/practice-tests';

export function PracticeTestBuilder({ onSave }: { onSave: (test: PracticeTest) => void }) {
  const [kind, setKind] = useState<'choice' | 'translate'>('choice');
  const [error, setError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');

  const example = kind === 'choice' ? 'She ___ here. | is | am | are' : 'Она здесь. | She is here.';


  const prompt = [
    'Составь тест по английскому на указанное ниже правило.',
    'Правило и примеры: [вставь правило или объяснение из урока]',
    'Уровень: [A1]. Количество заданий: [10].',
    kind === 'choice'
      ? 'В каждой строке: английское предложение с одним пропуском ___ | правильный ответ | неверный вариант | неверный вариант. Верный ответ всегда первый после предложения. Только один вариант должен подходить.'
      : 'В каждой строке: русское предложение | правильный перевод на английский. Если есть другие естественные переводы с этим правилом, добавь их через |.',
    'Проверяй указанное правило в каждом задании. Используй лексику выбранного уровня.',
    'Верни только строки заданий. Без заголовка, нумерации, пояснений и блока кода.',
  ].join('\n');

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopyStatus('Промпт скопирован.');
    } catch {
      setCopyStatus('Выдели и скопируй текст промпта вручную.');
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const id = `t-${crypto.randomUUID().replaceAll('-', '').slice(0, 18)}`;
      onSave(makePracticeTest(id, String(data.get('title')), kind, String(data.get('items'))));
      setError('');
      form.reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось сохранить тест.');
    }
  }

  return (
    <details>
      <summary>Создать тест</summary>
      <form onSubmit={submit} className="en-ex">
        <label>
          Название <input name="title" maxLength={120} required />
        </label>
        <label>
          Тип заданий{' '}
          <select value={kind} onChange={(event) => setKind(event.target.value === 'translate' ? 'translate' : 'choice')}>
            <option value="choice">Выбор ответа</option>
            <option value="translate">Перевод на английский</option>
          </select>
        </label>
        <label>
          Промпт для ИИ
          <textarea rows={8} readOnly value={prompt} onFocus={(event) => event.currentTarget.select()} />
        </label>
        <div>
          <Button type="button" onClick={copyPrompt}>Скопировать промпт</Button>
          <p role="status">{copyStatus}</p>
          <p className="muted">Подставь своё правило в скопированный промпт, отправь его ИИ и вставь ответ в поле «Задания».</p>
        </div>
        <label>
          Задания, по одному на строку
          <textarea name="items" rows={6} maxLength={20000} placeholder={example} required />
        </label>
        <p className="muted">
          {kind === 'choice' ? 'После предложения с пропуском укажи верный ответ, затем неверные варианты. Разделитель — |.' : 'После русского предложения укажи допустимые переводы через |.'}
          {' '}Тесты сохраняются в этом браузере.
        </p>
        {error ? <p role="alert">{error}</p> : null}
        <Button type="submit" variant="solid">Сохранить тест</Button>
      </form>
    </details>
  );
}
