import {useEffect, useState} from 'react';
import {Volume2, VolumeX} from 'lucide-react';
import {muteBrutalistSounds, playBrutalistHover, playBrutalistSound, primeBrutalistAudio, setBrutalistHoverEnabled} from './brutalist-sound';

const preferenceKey = 'iizm.brutalist.sound';

function readPreference() {
  try { return localStorage.getItem(preferenceKey) !== 'off'; }
  catch { return true; }
}

function playClick(event: MouseEvent) {
  if (!(event.target instanceof Element) || event.button !== 0) return;
  const control = event.target.closest('button, a[href]');
  if (!control || control.closest('dialog, .br-sound-toggle') || control.matches('[aria-current="page"], [aria-pressed="true"], :disabled')) return;
  if (control.closest('.br-section-nav')) playBrutalistSound('clack');
  else if (control.closest('.br-dir-pages, .programme__more')) playBrutalistSound('crinkle');
  else playBrutalistSound('tick');
}

function playSelection(event: Event) {
  if (event.target instanceof HTMLSelectElement || (event.target instanceof HTMLInputElement && event.target.type === 'radio')) {
    playBrutalistSound('tick');
  }
}

function hoverTarget(target: EventTarget | null) {
  if (!(target instanceof Element) || target.closest('dialog')) return null;
  const control = target.closest('button, a[href], select, input[type="search"], label, .programme-entry');
  return control?.matches(':disabled, [aria-disabled="true"]') ? null : control;
}

function playHover(event: PointerEvent) {
  if (event.pointerType === 'touch' || event.buttons) return;
  const control = hoverTarget(event.target);
  if (control && control !== hoverTarget(event.relatedTarget)) playBrutalistHover();
}

export function connectBrutalistAudio(archive: HTMLElement) {
  setBrutalistHoverEnabled(true);
  archive.addEventListener('pointerover', playHover, true);
  archive.addEventListener('pointerdown', primeBrutalistAudio, true);
  archive.addEventListener('keydown', primeBrutalistAudio, true);
  archive.addEventListener('touchend', primeBrutalistAudio, {capture: true, passive: true});
  archive.addEventListener('click', playClick, true);
  archive.addEventListener('change', playSelection, true);
  return () => {
    muteBrutalistSounds();
    archive.removeEventListener('pointerover', playHover, true);
    archive.removeEventListener('pointerdown', primeBrutalistAudio, true);
    archive.removeEventListener('keydown', primeBrutalistAudio, true);
    archive.removeEventListener('touchend', primeBrutalistAudio, true);
    archive.removeEventListener('click', playClick, true);
    archive.removeEventListener('change', playSelection, true);
  };
}

export function BrutalistAudioControls() {
  const [enabled, setEnabled] = useState(readPreference);
  useEffect(() => {
    const archive = document.getElementById('root');
    if (archive && enabled) return connectBrutalistAudio(archive);
  }, [enabled]);

  if (!('AudioContext' in window) && !('webkitAudioContext' in window)) return null;
  function toggle() {
    const next = !enabled;
    setEnabled(next);
    try { localStorage.setItem(preferenceKey, next ? 'on' : 'off'); }
    catch { /* The button also works when storage is unavailable. */ }
    if (next) playBrutalistSound('clack');
    else muteBrutalistSounds();
  }
  const Icon = enabled ? Volume2 : VolumeX;
  return (
    <button type="button" className="br-sound-toggle" aria-pressed={enabled} aria-label="Звуки интерфейса"
      title={enabled ? 'Выключить звуки интерфейса' : 'Включить звуки интерфейса'} onClick={toggle}>
      <Icon size={17} aria-hidden="true"/><span>{enabled ? 'Звук вкл.' : 'Звук выкл.'}</span>
    </button>
  );
}
