// Something to write in. See keyboard.ts for why every field is a textarea of one line.
import { useState } from 'react';
import { Pencil } from './icons.tsx';
import { writing } from './keyboard.ts';

/** A name that can be changed: a tap on it opens the field. empty: what stands there as long as there is none. */
export function Edit({
  id,
  label,
  value,
  most,
  done,
  empty = '',
}: {
  id: string;
  label: string;
  value: string;
  most: number;
  done: (v: string) => void;
  empty?: string;
}) {
  const [v, set] = useState<string | null>(null),
    end = () => {
      if (v !== null && v.trim() !== value) done(v);
      set(null);
    };
  if (v === null)
    return (
      <button type="button" className="edit" aria-label={`${label}: ${value || empty}. Change it`} onClick={() => set(value)}>
        <span>{value || empty}</span>
        <Pencil />
      </button>
    );
  return (
    <form
      className="name"
      onSubmit={e => {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <Field
        id={id}
        aria-label={label}
        autoFocus
        value={v}
        maxLength={most}
        enterKeyHint="done"
        onFocus={e => e.target.select()}
        change={set}
        enter={() => writing()?.blur()}
        onBlur={end}
      />
    </form>
  );
}
/** One line to write in. */
export function Field({
  change,
  enter,
  ...o
}: { change: (v: string) => void; enter: () => void } & Omit<React.ComponentProps<'textarea'>, 'onChange' | 'onKeyDown'>) {
  return (
    <textarea
      rows={1}
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      {...o}
      onKeyDown={e => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault();
          enter();
        }
      }}
      onChange={e => {
        if ((e.nativeEvent as InputEvent).inputType === 'insertLineBreak') enter();
        else change(e.target.value.replace(/[\r\n]+/g, ' '));
      }}
    />
  );
}
