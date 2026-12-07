'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/shared/ui/Button';
import { makePracticeTest, type PracticeTest } from '../content/practice-tests';

export function PracticeTestBuilder({ onSave }: { onSave: (test: PracticeTest) => void }) {
  const [kind, setKind] = useState<'choice' | 'translate'>('choice');
  const [error, setError] = useState('');
  const example = kind === 'choice' ? 'She ___ here. | is | am | are' : 'Она здесь. | She is here.';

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
