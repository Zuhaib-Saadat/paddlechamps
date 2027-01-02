// The pet's page in the locker.
import { useEffect, useState, type ReactNode } from 'react';
import { CARE, rests, type Tending } from '../care.ts';
import { PARTS, nameOf, write } from '../wardrobe.ts';
import { Paw } from './icons.tsx';
import { Btn, Coins, type P } from './parts.tsx';
import { Thing } from './Thing.tsx';

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Who stands behind the player, and how they are looked after. */
export function Pets({ game, care, told }: P & { care: (by: Tending) => void; told: ReactNode }) {
  const c = game.fitting.care,
    now = Date.now(),
    pet = game.pet,
    name = pet && nameOf('pet', pet),
    base = write({ ...game.outfit, pet: 0 }),
    [, again] = useState(0),
    waits = (['pat', 'feed'] as const).map(w => rests(c, w, now)).filter(w => w > 0),
    next = waits.length ? Math.min(...waits) : 0;
  // Only when it would like something again, not every second: nobody has to watch a clock.
  useEffect(() => {
    if (!next) return;
    const t = setTimeout(() => again(n => n + 1), next + 200);
    return () => clearTimeout(t);
  }, [next]);
  const button = (by: Tending, text: string) => {
    const left = rests(c, by, now);
    return (
      <Btn kind="main" disabled={left > 0} onClick={() => care(by)}>
        <b>{text}</b>
        <small>{left > 0 ? `Again at ${clock(now + left)}` : c.n < CARE.paid ? `+${CARE.xp} XP` : 'Just for fun'}</small>
      </Btn>
    );
  };
  return (
    <div className="rack pets" data-scroll>
      {pet ? (
        <>
          <div className="care">
            {button('pat', 'Pet')}
            {button('feed', 'Feed')}
          </div>
          {told && <p className="told">{told}</p>}
          <div className="week">
            <span>
              <b>{c.met ? 'Done for this week!' : c.goal === 1 ? 'Once a day, 5 days a week' : `${c.goal} times a day, 5 days a week`}</b>
              <small>
                {c.met
                  ? c.goal < CARE.most
                    ? `Next week: ${c.goal + 1} times a day`
                    : "It doesn't get any harder than this"
                  : `Today ${Math.min(c.n, c.goal)} of ${c.goal}. Petting and feeding both count`}
              </small>
            </span>
            <i className="paws" role="img" aria-label={`${c.days} of ${CARE.days} days`}>
              {Array.from({ length: CARE.days }, (_, i) => (
                <span key={i} className={i < c.days ? 'on' : ''}>
                  <Paw />
                </span>
              ))}
            </i>
            <span className="pays">
              <small>{CARE.week.xp} XP</small>
              <Coins n={CARE.week.coins * c.goal} />
            </span>
          </div>
        </>
      ) : (
        <p className="told">Pick a pet to cheer for you at every match.</p>
      )}
      <h4>{name ? 'Pick another pet' : 'Pick your pet'}</h4>
      <div className="things" role="group" aria-label="Pet">
        {[...PARTS.pet.slice(1), 'none' as const].map((id, i) => (
          <Thing
            key={id}
            game={game}
            part="pet"
            id={id}
            base={base}
            on={id === (pet ?? 'none')}
            tried={false}
            late={i}
            fresh={false}
            onClick={() => game.fitting.tryOn('pet', id)}
          />
        ))}
      </div>
    </div>
  );
}
