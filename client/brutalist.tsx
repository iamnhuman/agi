import {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowUp, ArrowUpRight, Settings2} from 'lucide-react';
import {ArchiveMark, type ArchiveView} from './brutalist-cover';
import {cardFromHash} from './brutalist-card-link';
import {BrutalistDirectory} from './brutalist-directory';
import {BrutalistAudioControls} from './brutalist-audio-controls';
import {BrutalistVideos} from './brutalist-videos';
import {adminUrl, catalogUrl, showLocalAdmin} from './config';
import {loadCatalog, type InitialCatalog} from './startup';
import './brutalist.css';

function sectionFromHash(hash: string) {
  return hash === '#screenings' || hash === '#videos' || hash === '#video-archive' || /^#year-\d{4}$/.test(hash) || cardFromHash(hash)?.mode === 'screenings';
}

function viewFromLocation(): ArchiveView {
  if (cardFromHash(window.location.hash)) return 'atlas';
  const choice = new URLSearchParams(window.location.search).get('view');
  return choice === 'graph' || choice === 'index' ? choice : 'atlas';
}

function BrutalistArchive() {
  const [hash, setHash] = useState(() => window.location.hash);
  const [view, setView] = useState<ArchiveView>(viewFromLocation);
  const logo = new URLSearchParams(window.location.search).get('logo');
  function changeView(next: ArchiveView) {
    const url = new URL(window.location.href);
    const card = cardFromHash(url.hash);
    if (card && next !== 'atlas') { url.hash = card.mode; setHash(url.hash); }
    if (next === 'atlas') url.searchParams.delete('view'); else url.searchParams.set('view',next);
    window.history.replaceState(window.history.state,'',url);
    setView(next);
  }
  const videos = sectionFromHash(hash);
  const [catalog, setCatalog] = useState<InitialCatalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    loadCatalog(catalogUrl, fetch, controller.signal).then(data => {
      if (!controller.signal.aborted) setCatalog(data);
    }).catch(() => {if (!controller.signal.aborted) setFailed(true);});
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    const syncSection = () => { setHash(window.location.hash); setView(viewFromLocation()); };
    window.addEventListener('hashchange', syncSection);
    window.addEventListener('popstate', syncSection);
    return () => {
      window.removeEventListener('hashchange', syncSection);
      window.removeEventListener('popstate', syncSection);
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [hash, view]);

  return <div className="br-sheet" data-view={view}>
    <header className="br-masthead">
      <a href="#artists" className="br-brand" aria-label="ИИзм — главная" onClick={() => window.scrollTo(0, 0)}><ArchiveMark variant={logo}/></a>
      <nav className="br-section-nav" aria-label="Разделы архива">
        <a href="#artists" aria-current={!videos ? 'page' : undefined} onClick={() => window.scrollTo(0, 0)}>
          Каталог
        </a>
        <a href="#screenings" aria-current={videos ? 'page' : undefined} onClick={() => window.scrollTo(0, 0)}>
          Видеохроника
        </a>
      </nav>
      <div className="br-mast-tools">
        {showLocalAdmin && <a className="br-admin-link" href={adminUrl + (videos ? '/#videos' : '/#catalog')}
          aria-label="Администрирование" title="Администрирование"><Settings2 size={17} aria-hidden="true"/><span>Администрирование</span></a>}
        <BrutalistAudioControls/>
        <a className="br-change-design" href={window.location.protocol === 'file:' ? './index.html' : './'} aria-label="Перейти к оригинальному дизайну ASI Alert" title="Перейти к оригинальному дизайну ASI Alert">
          <span>Оригинал</span><ArrowUpRight size={17} aria-hidden="true"/>
        </a>
      </div>
    </header>
    <div className="br-content">
      <main>
        {catalog ? (videos ? <BrutalistVideos videos={catalog.videos} view={view} onView={changeView}/> :
          <BrutalistDirectory artists={catalog.artists} sections={catalog.sections} view={view} onView={changeView}/>) :
          <div className="br-loading">
            {failed ? <><p role="alert">Не удалось загрузить архив.</p><button type="button" onClick={() => {
              setFailed(false); setAttempt(value => value + 1);
            }}>Повторить загрузку</button></> : <p role="status">Загрузка архива…</p>}
          </div>}
      </main>
      {view === 'index' && <footer className="br-footer">
        <a href="#artists" className="br-footer-brand" aria-label="ИИзм — главная" onClick={() => window.scrollTo(0, 0)}><ArchiveMark variant={logo}/></a>
        <button className="br-footer-top" type="button" onClick={() => {
          document.querySelector<HTMLElement>('.br-section-nav [aria-current="page"]')?.focus({preventScroll: true});
          window.scrollTo(0, 0);
        }}>Наверх <ArrowUp size={16} aria-hidden="true"/></button>
      </footer>}
    </div>
  </div>;
}

createRoot(document.getElementById('root')!).render(<BrutalistArchive/>);
