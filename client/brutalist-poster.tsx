import type {CSSProperties} from 'react';
import {Link2} from 'lucide-react';
import {hashId, type FieldMode} from './brutalist-field-layout';
import {cardHash} from './brutalist-card-link';
import {connectPosterTitle} from './brutalist-poster-layout';

export function CardPermalink({mode, id, name, className}: {mode: FieldMode; id: string; name: string; className?: string}) {
  return <a className={className} href={cardHash(mode, id)} title="Открыть карточку в атласе"
    aria-label={'Ссылка на карточку — ' + name}><Link2 size={15} aria-hidden="true"/></a>;
}

export function posterStyle(id: string): CSSProperties {
  const hash = hashId(id);
  return {
    '--br-hang': ((hash & 255) / 255).toFixed(2),
    '--br-angle': (((hash >>> 8 & 255) / 255 - .5) * 3.2).toFixed(2) + 'deg',
    '--br-aspect': (1.25 + (hash >>> 16 & 255) / 255 * .30).toFixed(3),
  } as CSSProperties;
}

export function PosterTitle({name, heading = false}: {name: string; heading?: boolean}) {
  const Tag = heading ? 'h3' : 'strong';
  return <Tag className="br-poster-name">
    <span ref={connectPosterTitle}>{name}</span>
  </Tag>;
}
