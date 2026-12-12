import {useRef, useState} from 'react';

export function BrutalistPortrait({src, name, eager, film, contain}: {
  src: string;
  name: string;
  eager: boolean;
  film: boolean;
  contain?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const bleed = useRef<HTMLCanvasElement>(null);
  const hasImage = Boolean(src && !failed);
  return <span className="br-dir-portrait br-poster-art" aria-hidden="true" data-film={hasImage && film ? true : undefined}
    data-contain={contain || undefined}>
    {contain && hasImage && <canvas ref={bleed} width={256} height={1}/>}
    {hasImage
      ? <img src={src} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer"
          onLoad={event => {
            const img = event.currentTarget, strip = bleed.current;
            if (strip && img.naturalHeight) strip.getContext('2d')?.drawImage(img, 0, img.naturalHeight - 1, img.naturalWidth, 1, 0, 0, strip.width, 1);
          }} onError={() => setFailed(true)}/>
      : <span className="br-dir-initial">{Array.from(name.trim())[0]?.toLocaleUpperCase('ru')}</span>}
  </span>;
}
