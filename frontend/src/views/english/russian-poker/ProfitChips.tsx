import { ChipStack } from '../../../widgets/card-table/components/ChipStack';
import { TableDefs } from '../../../widgets/card-table/components/TableDefs';
import { adjust, summary, values, type Stack } from './profit-chips';
import { russianCopy, type Locale } from './copy';
import s from './multiplier.module.css';

const money=(amount:number)=>'$'+amount.toLocaleString('en-US',{
  minimumFractionDigits:Number.isInteger(amount)?0:2,
  maximumFractionDigits:2,
});

export function ProfitChips({stack,onChange,locale,showTotal=true,compact=false}:{showTotal?:boolean;compact?:boolean;stack:Stack;onChange:(stack:Stack)=>void;locale:Locale}) {
  const {t}=russianCopy(locale);
  const {count,dollars}=summary(stack);
  return <div className={s.chipPad+(compact?' '+s.chipPadCompact:'')}>
    <TableDefs/>
    {showTotal && <div className={s.chipTotal}>
      <output aria-live="polite">{t('chips')} × {count} · {money(dollars)}</output>
      <button type="button" disabled={!count} onClick={()=>onChange({})}>{t('Clear field')}</button>
    </div>}
    <div className={s.chipGrid}>
      {[...values].reverse().map(value=>{
        const n=stack[value]??0;
        return <div className={s.chipRow} key={value} data-active={n>0}>
          <button type="button" aria-label={t('Add chip')+' $'+value} disabled={dollars+value>9999999}
            onClick={()=>onChange(adjust(stack,value,1))}>
            <span>{value===0.5
              ? <i className={s.halfChip} aria-hidden="true">$½</i>
              : <ChipStack amount={value} width={34} denominations={[value]}/>}
              {money(value)}</span>
            <span>× {n}{showTotal && <b>{money(n*value)}</b>}</span>
          </button>
          <button type="button" aria-label={t('Remove chip')+' $'+value} disabled={!n}
            onClick={()=>onChange(adjust(stack,value,-1))}>−</button>
        </div>;
      })}
    </div>
  </div>;
}
