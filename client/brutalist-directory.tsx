import {useId, useMemo, useRef, useState} from 'react';
import {ArrowUpRight, Pencil, Shuffle, X} from 'lucide-react';
import {matchesArtistSearch} from '@/lib/artist-search';
import {getCatalogPage, type CatalogPageSelection} from '@/lib/catalog-pagination';
import type {Artist, Section} from '@/lib/types';
import {BrutalistCover, type ViewControls} from './brutalist-cover';
import {CardPermalink, PosterTitle, posterStyle} from './brutalist-poster';
import {BrutalistPortrait} from './brutalist-portrait';
import type {AtlasEntry} from './brutalist-prints';
import {adminUrl, showLocalAdmin} from './config';
import './brutalist-directory.css';

const initialFilters = {query: '', section: '', kind: '', rating: '', sort: 'posting'};
const nameOrder = new Intl.Collator('ru', {sensitivity: 'base', numeric: true});
const kindNames = {artist: 'Артист', collective: 'Проект', media: 'Медиа'};
type Choice = {value: string; label: string};
const kinds = [
  {value: '', label: 'Все'}, {value: 'artist', label: 'Артисты'},
  {value: 'media', label: 'Медиа'}, {value: 'collective', label: 'Проекты'},
];
const ratings = [{value: '', label: 'Все рейтинги'}, ...['A', 'AA', 'AAA', 'AAA+'].map(value => ({value, label: value}))];
const sortOrders = [
  {value: 'posting', label: 'По публикации'}, {value: 'name', label: 'А–Я'}, {value: 'random', label: 'Случайно'},
];
const imageModes = [{value: 'color', label: 'Исходный цвет'}, {value: 'film', label: 'Плёнка'}];

function ChoiceGroup({label, choices, value, onChange}: {
  label: string; choices: Choice[]; value: string; onChange: (value: string) => void;
}) {
  const name = useId();
  return <fieldset className="br-dir-choices">
    <legend>{label}</legend>
    <div className="br-dir-options">{choices.map(choice => <label key={choice.value}>
      <input type="radio" name={name} value={choice.value} checked={choice.value === value}
        onChange={() => onChange(choice.value)}/>
      <span>{choice.label}</span>
    </label>)}</div>
  </fieldset>;
}

function DirectoryPages({page, count, label, onChange}: {
  page: CatalogPageSelection; count: number; label: string; onChange: (page: CatalogPageSelection) => void;
}) {
  return <nav className="br-dir-pages" aria-label={label}>
    <span aria-hidden="true">Листы</span>
    {Array.from({length: count}, (_, i) => i + 1).map(number =>
      <button type="button" key={number} aria-label={`Лист ${number}`} aria-current={number === page ? 'page' : undefined}
        onClick={() => onChange(number)}>{number}</button>
    )}
    <button type="button" aria-label="Все записи на одном листе" aria-current={page === 'all' ? 'page' : undefined}
      onClick={() => onChange('all')}>Все</button>
  </nav>;
}

export function BrutalistDirectory({artists, sections, view, onView}: ViewControls & {artists: Artist[]; sections: Section[]}) {
  const [filters, setFilters] = useState(initialFilters);
  const [film, setFilm] = useState(false);
  const [requestedPage, setRequestedPage] = useState<CatalogPageSelection>(1);
  const [randomRanks, setRandomRanks] = useState<Map<string, number>>(new Map());
  const resultsStart = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const sectionNames = useMemo(() => new Map(sections.map(section => [section.id, section.name])), [sections]);
  const regions = useMemo(() => [
    {value: '', label: 'Все регионы'}, ...sections.map(section => ({value: section.id, label: section.name})),
  ], [sections]);
  const matches = useMemo(() => {
    const filtered = artists.filter(artist =>
      (!filters.section || artist.section === filters.section) &&
      (!filters.kind || (artist.kind || 'artist') === filters.kind) &&
      (!filters.rating || (artist.rating || 'A') === filters.rating) &&
      matchesArtistSearch(artist, filters.query)
    );
    if (filters.sort === 'name') filtered.sort((a, b) => nameOrder.compare(a.name, b.name));
    if (filters.sort === 'random') filtered.sort((a, b) => (randomRanks.get(a.id) ?? 1) - (randomRanks.get(b.id) ?? 1));
    return filtered;
  }, [artists, filters, randomRanks]);
  const entries = useMemo<AtlasEntry[]>(() => matches.map(artist => ({
    id: artist.id,
    name: artist.name,
    image: artist.image,
    label: kindNames[artist.kind || 'artist'],
    detail: [artist.platform, sectionNames.get(artist.section) || artist.section].filter(Boolean).join(' · '),
    rating: artist.rating || 'A',
    platform: artist.platform, region: sectionNames.get(artist.section) || artist.section,
    contain: artist.kind === 'media' || artist.kind === 'collective',
    editHref: showLocalAdmin ? adminUrl + '/?edit=' + encodeURIComponent(artist.id) + '#catalog' : undefined,
    href: artist.url,
    action: artist.platform || 'Открыть профиль',
  })), [matches, sectionNames]);
  const {page, pageCount, start, end, total} = getCatalogPage(matches.length, requestedPage);
  const hasImages = matches.some(artist => artist.image);
  const activeSettings = [
    sectionNames.get(filters.section), filters.rating,
    filters.sort !== 'posting' && sortOrders.find(option => option.value === filters.sort)?.label,
    film && 'Плёнка',
  ].filter(Boolean);
  const isFiltered = activeSettings.length > 0 || filters.kind || filters.query;

  function updateFilter(key: keyof typeof initialFilters, value: string) {
    setFilters(current => ({...current, [key]: value}));
    setRequestedPage(current => current === 'all' ? current : 1);
  }
  function resetFilters() {
    setFilters(initialFilters);
    setFilm(false);
    setRequestedPage(1);
    search.current?.focus();
  }
  function shuffle() {
    setRandomRanks(new Map(artists.map(artist => [artist.id, Math.random()])));
    updateFilter('sort', 'random');
  }
  function changePage(next: CatalogPageSelection, returnToStart = false) {
    setRequestedPage(next);
    if (returnToStart) {
      resultsStart.current?.focus({preventScroll: true});
      resultsStart.current?.scrollIntoView({block: 'start'});
    }
  }

  return <BrutalistCover mode="artists" items={entries} view={view} onView={onView} film={film}
    query={filters.query} searchRef={search} onQueryChange={query => updateFilter('query', query)}
    filterCount={activeSettings.length + Number(!!filters.kind)} onReset={isFiltered ? resetFilters : undefined}
    filters={<>
      <ChoiceGroup label="Тип" choices={kinds} value={filters.kind} onChange={value => updateFilter('kind', value)}/>
      <ChoiceGroup label="Регион" choices={regions} value={filters.section} onChange={value => updateFilter('section', value)}/>
      <ChoiceGroup label="Рейтинг" choices={ratings} value={filters.rating} onChange={value => updateFilter('rating', value)}/>
      <ChoiceGroup label="Порядок" choices={sortOrders} value={filters.sort}
        onChange={value => value === 'random' ? shuffle() : updateFilter('sort', value)}/>
      {hasImages && <ChoiceGroup label="Портреты" choices={imageModes} value={film ? 'film' : 'color'}
        onChange={value => setFilm(value === 'film')}/>}
      {filters.sort === 'random' && <button type="button" className="br-filter-reset" onClick={shuffle}>
        <Shuffle size={14} aria-hidden="true"/>Перемешать
      </button>}
    </>}
    empty={<>
      <p>{artists.length ? 'Подходящих записей нет.' : 'В каталоге пока нет записей.'}</p>
      {artists.length > 0 && <button type="button" onClick={resetFilters}>Сбросить поиск и фильтры</button>}
    </>}>
    {zoom => <div className="br-directory">
      <div className="br-dir-listing">
        <div ref={resultsStart} tabIndex={-1} className="br-dir-results">
          <span role="status">{total > 0 ? `Показано ${start + 1}–${end} из ${total}` : 'Найдено 0'}</span>
          {zoom}
          {activeSettings.length > 0 && <span className="br-dir-active-settings">{activeSettings.join(' / ')}</span>}
          {filters.sort === 'random' && <button type="button" className="br-dir-action" onClick={shuffle}>
            <Shuffle size={14} aria-hidden="true"/>Перемешать
          </button>}
          {isFiltered && total > 0 && <button type="button" className="br-dir-action" onClick={resetFilters}>
            <X size={14} aria-hidden="true"/>Сбросить
          </button>}
          {pageCount > 1 && <DirectoryPages page={page} count={pageCount} label="Листы перед списком участников" onChange={changePage}/>}
        </div>
        <ol className="br-dir-index" start={start + 1}>
          {matches.slice(start, end).map((artist, i) => {
            const region = sectionNames.get(artist.section) || artist.section;
            const rating = artist.rating || 'A';
            return <li key={artist.id} className="br-dir-frame" style={posterStyle(artist.id)} data-kind={artist.kind || 'artist'} data-rating={rating}>
              <a className="br-dir-entry br-poster" href={artist.url} target="_blank" rel="noopener noreferrer">
                <BrutalistPortrait key={artist.image} src={artist.image} name={artist.name} eager={i < 9} film={film}
                  contain={artist.kind === 'media' || artist.kind === 'collective'}/>
                <span className="br-poster-copy">
                  <span className="br-poster-kicker">
                    {kindNames[artist.kind || 'artist']} · <span aria-label={`Рейтинг ${rating}`}>{rating}</span>
                  </span>
                  <PosterTitle name={artist.name}/>
                  <span className="br-poster-credit">{[artist.platform || 'Источник', region].filter(Boolean).join(' · ')}
                    <ArrowUpRight size={12} aria-hidden="true"/>
                  </span>
                </span>
              </a>
              <CardPermalink mode="artists" id={artist.id} name={artist.name} className="br-index-permalink"/>
              {showLocalAdmin && <a className="br-dir-edit" href={`${adminUrl}/?edit=${encodeURIComponent(artist.id)}#catalog`}
                aria-label={`Редактировать запись «${artist.name}»`} title="Редактировать запись"><Pencil size={14} aria-hidden="true"/></a>}
            </li>;
          })}
        </ol>
        {pageCount > 1 && <DirectoryPages page={page} count={pageCount} label="Листы после списка участников"
          onChange={next => changePage(next, true)}/>}
      </div>
    </div>}
  </BrutalistCover>;
}
