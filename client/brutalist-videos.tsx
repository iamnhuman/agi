import {useEffect, useMemo, useRef, useState} from 'react';
import {flushSync} from 'react-dom';
import {ArrowDown, ArrowUp, ArrowUpRight, Pencil, Play, X} from 'lucide-react';
import {adminUrl, showLocalAdmin} from './config';
import {orderVideos} from '@/lib/video-order.mjs';
import {soundcloudPlayerUrl} from '@/lib/soundcloud.mjs';
import type {Video} from '@/lib/types';
import {BrutalistCover, type ViewControls} from './brutalist-cover';
import {CardPermalink, PosterTitle, posterStyle} from './brutalist-poster';
import {fitVideoCover} from './brutalist-video-crop';
import type {AtlasEntry} from './brutalist-prints';
import './brutalist-videos.css';

const pageSize = 24;
const dateFormat = new Intl.DateTimeFormat('ru-RU', {day: 'numeric', month: 'short', year: 'numeric'});
const monthFormat = new Intl.DateTimeFormat('ru-RU', {month: 'long'});

function groupByMonth(works: Video[]) {
  const months: {period: string; month: string; year: string; start: number; works: Video[]}[] = [];
  for (const [index, work] of works.entries()) {
    const period = /^\d{4}-(?:0[1-9]|1[0-2])(?=-)/.exec(work.publishedAt)?.[0] ?? '';
    let group = months.at(-1);
    // A manually positioned work keeps its place even when its month occurs again.
    if (!group || group.period !== period) {
      group = {period, month: period ? monthFormat.format(new Date(period + '-01T12:00:00')) : 'Без даты',
        year: period.slice(0, 4), start: index, works: []};
      months.push(group);
    }
    group.works.push(work);
  }
  return months;
}

function workDate(video: Video) {
  if (!video.publishedAt) return 'Без даты';
  const date = new Date(video.publishedAt + 'T12:00:00');
  return Number.isNaN(date.getTime()) ? 'Без даты' : dateFormat.format(date);
}

function videoThumbnail(video: Video) {
  return video.videoId ? 'https://i.ytimg.com/vi/' + encodeURIComponent(video.videoId) + '/hqdefault.jpg' : '';
}

export function playerFor(video: Video) {
  if (video.platform === 'SoundCloud') {
    const src = soundcloudPlayerUrl(video.url);
    return src ? {kind: 'audio', src} as const : null;
  }
  if (video.media) return {kind: 'file', src: video.media} as const;
  if (video.videoId) {
    return {kind: 'youtube', src: 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(video.videoId) + '?autoplay=1&rel=0'} as const;
  }
  return null;
}

type Player = NonNullable<ReturnType<typeof playerFor>>;
type Screening = {video: Video; player: Player};

export function ScreeningDialog({video, player, onDismiss}: Screening & {onDismiss: () => void}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog ref={dialogRef} className="programme-dialog" aria-labelledby="programme-screen-title"
      onClose={event => {if (!event.currentTarget.open) onDismiss();}}
      onClick={event => {if (event.target === event.currentTarget) dialogRef.current?.close();}}>
      <div className="programme-dialog__body">
        <div className="programme-dialog__heading">
          <h2 id="programme-screen-title">{video.name}</h2>
          <button type="button" autoFocus onClick={() => dialogRef.current?.close()}>Закрыть <X size={16} aria-hidden="true"/></button>
        </div>
        {failed ? <p className="programme-dialog__error" role="alert">Плеер не загрузился. Работу можно открыть в источнике.</p> :
          player.kind === 'file' ?
            <video src={player.src} poster={video.image || undefined} controls autoPlay playsInline onError={() => setFailed(true)}/> :
            <iframe title={video.name + ' — ' + video.platform} src={player.src} data-audio={player.kind === 'audio'}
              referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen onError={() => setFailed(true)}/>}
        <a className="programme-dialog__source" href={video.url} target="_blank" rel="noopener noreferrer">
          Открыть источник <span>{video.platform} ↗</span>
        </a>
      </div>
    </dialog>
  );
}

type ProgrammeEntryProps = {
  video: Video;
  onPlay: (screening: Screening) => void;
  position: number;
};

function ProgrammeEntry({video, onPlay, position}: ProgrammeEntryProps) {
  const fallback = videoThumbnail(video);
  const [badSources, setBadSources] = useState<string[]>([]);
  const cover = [video.image, fallback].find(src => src && !badSources.includes(src));
  const player = playerFor(video);
  const action = player ? (player.kind === 'audio' ? 'Слушать' : 'Смотреть') : 'Открыть источник';
  const dateLabel = video.dateSource === 'manual' ? 'Указана куратором' :
    video.platform === 'Telegram' ? 'Дата поста' : 'Дата публикации';
  const date = workDate(video);

  return (
    <article className="programme-entry br-poster" style={posterStyle(video.id)}>
      <CardPermalink mode="screenings" id={video.id} name={video.name} className="br-index-permalink"/>
      <div className="programme-entry__frame br-poster-art">
        {cover ? <img key={cover} src={cover} alt="" loading={position <= 8 ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer"
          crossOrigin={cover.startsWith('https://i.ytimg.com/') ? 'anonymous' : undefined}
          onLoad={event => fitVideoCover(event.currentTarget)}
          onError={() => setBadSources(sources => [...sources, cover])}/> : <span className="programme-entry__fallback" aria-hidden="true">{video.name.slice(0, 1)}</span>}
        <span className="programme-entry__mark" aria-hidden="true">
          {player ? <Play size={14} fill="currentColor"/> : <ArrowUpRight size={17}/>}
        </span>
      </div>
      <div className="programme-entry__caption br-poster-copy">
        <span className="br-poster-kicker">{video.platform}{video.section && ' · ' + (video.section === 'runet' ? 'Рунет' : 'Мир')}</span>
        <PosterTitle name={video.name} heading/>
        {player ?
          <button className="programme-entry__work" type="button" aria-label={action + ' — ' + video.name}
            onClick={() => onPlay({video, player})}/> :
          <a className="programme-entry__work" href={video.url} target="_blank" rel="noopener noreferrer"
            aria-label={action + ' — ' + video.name}/>}
        <div className="programme-entry__sources br-poster-credit">
          {video.publishedAt && <time dateTime={video.publishedAt} title={dateLabel + ' — ' + date}
            aria-label={dateLabel + ', ' + date}>
            {date}
          </time>}
          <a href={video.url} target="_blank" rel="noopener noreferrer" aria-label={'Источник ' + video.name + ' — ' + video.platform}>
            <ArrowUpRight size={14} aria-hidden="true"/>
          </a>
          {showLocalAdmin && <a className="programme-entry__edit" href={adminUrl + '/?edit=' + encodeURIComponent(video.id) + '#videos'}
            aria-label={'Редактировать ' + video.name} title="Редактировать запись"><Pencil size={13} aria-hidden="true"/></a>}
        </div>
      </div>
    </article>
  );
}

function yearFromHash() {
  return /^#year-(\d{4})$/.exec(window.location.hash)?.[1] || '';
}

export function BrutalistVideos({videos, view, onView}: ViewControls & {videos: Video[]}) {
  const [query, setQuery] = useState('');
  const [year, setYear] = useState(yearFromHash);
  const [order, setOrder] = useState<'desc' | 'asc'>('desc');
  const [limit, setLimit] = useState(pageSize);
  const [screening, setScreening] = useState<Screening | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const years = useMemo(() => [...new Set(videos.map(video => video.publishedAt?.slice(0, 4)).filter(Boolean))].sort(), [videos]);
  const works = useMemo(() => {
    const search = query.trim().toLocaleLowerCase('ru');
    return orderVideos(videos, order).filter(video =>
      (!year || video.publishedAt?.startsWith(year + '-')) &&
      (video.name + ' ' + video.platform).toLocaleLowerCase('ru').includes(search));
  }, [videos, year, order, query]);
  const entries = useMemo<AtlasEntry[]>(() => works.map(video => {
    const player = playerFor(video);
    return {
      id: video.id,
      name: video.name,
      image: video.image,
      trimBars: true,
      fallbackImage: videoThumbnail(video),
      label: video.platform, detail: workDate(video), platform: video.platform,
      region: video.section === 'runet' ? 'Рунет' : video.section === 'world' ? 'Мир' : video.section,
      year: /^\d{4}/.exec(video.publishedAt)?.[0],
      href: video.url,
      editHref: showLocalAdmin ? adminUrl + '/?edit=' + encodeURIComponent(video.id) + '#videos' : undefined,
      action: player ? (player.kind === 'audio' ? 'Слушать' : 'Смотреть') : 'Открыть источник',
      onOpen: player ? () => setScreening({video, player}) : undefined,
    };
  }), [works]);

  useEffect(() => {
    function syncYear() {
      setYear(yearFromHash());
      setLimit(pageSize);
    }
    window.addEventListener('hashchange', syncYear);
    return () => window.removeEventListener('hashchange', syncYear);
  }, []);

  function changeYear(next: string) {
    setYear(next);
    setLimit(pageSize);
    window.location.hash = next ? 'year-' + next : 'videos';
  }

  const visibleCount = Math.min(works.length, limit);
  const months = useMemo(() => groupByMonth(works), [works]);
  const availableYears = year && !years.includes(year) ? [...years, year].sort() : years;
  function updateQuery(value: string) {
    setQuery(value);
    setLimit(pageSize);
  }
  function openMonth(group: typeof months[number]) {
    const through = group.start + Math.min(pageSize, group.works.length);
    if (through > limit) {
      // Mount the destination before moving focus there, including across load-more boundaries.
      flushSync(() => setLimit(Math.ceil(through / pageSize) * pageSize));
    }
    const heading = document.getElementById('programme-month-' + group.works[0].id);
    heading?.focus({preventScroll: true});
    heading?.scrollIntoView({block: 'start'});
  }

  function resetFilters() {
    setQuery('');
    setOrder('desc');
    changeYear('');
    searchRef.current?.focus();
  }

  return <>
    <BrutalistCover mode="screenings" items={entries} view={view} onView={onView} paused={!!screening}
      query={query} searchRef={searchRef} onQueryChange={updateQuery}
      filterCount={Number(!!year) + Number(order === 'asc')} onReset={query || year || order === 'asc' ? resetFilters : undefined}
      empty={<>
        <p>{videos.length ? 'По этим условиям работ не найдено.' : 'В архиве пока нет работ.'}</p>
        {videos.length > 0 && <button type="button" onClick={resetFilters}>Сбросить поиск и фильтры</button>}
      </>}
      filters={<>
        <fieldset className="programme__years">
          <legend>Год публикации</legend>
          {['', ...availableYears].map(value => <label key={value}>
            <input type="radio" name="programme-year" checked={year === value} onChange={() => changeYear(value)}/>
            <span>{value || 'Все годы'}</span>
          </label>)}
        </fieldset>
        <button className="programme__order" type="button" onClick={() => {
          setOrder(current => current === 'asc' ? 'desc' : 'asc');
          setLimit(pageSize);
        }}>
          {order === 'desc' ? <ArrowDown size={15} aria-hidden="true"/> : <ArrowUp size={15} aria-hidden="true"/>}
          {order === 'desc' ? 'Сначала поздние' : 'Сначала ранние'}
        </button>
      </>}>
      {zoom => <div className="programme">
        {zoom}
        {months.filter(group => group.start < limit).map((group, number) => <section className="programme-month" key={group.works[0].id}>
          <div className="programme-month__label">
            <h2 id={'programme-month-' + group.works[0].id} tabIndex={-1}>
              <span>{group.month}</span>{group.year && <small>{group.year}</small>}
            </h2>
            {months.length > 1 && <nav aria-label={'Соседние месяцы, ' + group.month + ' ' + group.year}>
              <button type="button" disabled={number === 0} onClick={() => openMonth(months[number - 1])}
                aria-label={number ? 'Перейти к месяцу — ' + months[number - 1].month + ' ' + months[number - 1].year : 'К предыдущему месяцу'}>
                <ArrowUp size={15} aria-hidden="true"/>
              </button>
              <button type="button" disabled={number === months.length - 1} onClick={() => openMonth(months[number + 1])}
                aria-label={number + 1 < months.length ? 'Перейти к месяцу — ' + months[number + 1].month + ' ' + months[number + 1].year : 'К следующему месяцу'}>
                <ArrowDown size={15} aria-hidden="true"/>
              </button>
            </nav>}
          </div>
          <div className="programme-month__works">
            {group.works.slice(0, limit - group.start).map((video, index) => <ProgrammeEntry key={video.id} position={group.start + index + 1} video={video} onPlay={setScreening}/>)}
          </div>
        </section>)}
        <footer className="programme__footer">
          <span role="status">Показано {visibleCount} из {works.length}</span>
          {visibleCount < works.length && <button className="programme__more" type="button" onClick={() => setLimit(current => current + pageSize)}>
            Показать ещё <ArrowDown size={18} aria-hidden="true"/>
          </button>}
        </footer>
      </div>}
    </BrutalistCover>
    {screening && <ScreeningDialog key={screening.video.id} {...screening} onDismiss={() => setScreening(null)}/>}
  </>;
}
