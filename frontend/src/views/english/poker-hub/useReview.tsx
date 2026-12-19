import { useState } from 'react';

type Entry<T> = { task:T; hits:number; wait:number };

export function useReview<T>(key:string, fresh:()=>T) {
  const [adaptive,setAdaptive] = useState(true);
  const [queue,setQueue] = useState<Entry<T>[]>(()=>{
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(saved)) return saved.filter(e=>e?.task && Number.isInteger(e.wait));
    } catch { /* Use session state when storage is unavailable. */ }
    return [];
  });
  const [task,setTask] = useState<T>(()=>queue.find(e=>!e.wait)?.task ?? fresh());
  const [warning,setWarning] = useState(false);
  const reviewing = queue.some(e=>e.task===task);
  function grade(ok:boolean) {
    const previous = queue.find(e=>e.task===task);
    const updated = queue.filter(e=>e!==previous).map(e=>({...e,wait:Math.max(0,e.wait-1)}));
    if (!ok || previous?.hits===0) updated.push({task,hits:ok?1:0,wait:ok?2:1});
    setQueue(updated);
    try { localStorage.setItem(key,JSON.stringify(updated)); }
    catch { setWarning(true); }
  }
  function next(generate:()=>T = fresh) {
    const due = adaptive && queue.find(e=>!e.wait);
    setTask(due ? due.task : generate());
  }
  const controls = <div>
    <label style={{display:'inline-flex',alignItems:'center',gap:8}}>
      <input style={{width:18,minHeight:18,height:18,appearance:'auto'}} type="checkbox" checked={adaptive}
        onChange={e=>setAdaptive(e.target.checked)}/> Адаптивный режим
    </label>
    <span> · Ошибок на повторение — {queue.length}</span>
    {reviewing && <strong> · Повтор</strong>}
    {warning && <p>Ошибки сохраняются только до выхода из тренажёра.</p>}
  </div>;
  return {task,grade,next,controls};
}
