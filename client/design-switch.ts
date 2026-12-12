export const alternateDesignName = 'простой вид';

export function followDesignSection(designLink: HTMLAnchorElement | null) {
  if (!designLink) return;
  const updateSection = () => {
    const hash = window.location.hash;
    const section = ['#catalog', '#videos', '#video-archive'].includes(hash) || /^#year-\d{4}$/.test(hash);
    designLink.hash = section ? hash : '';
  };
  updateSection();
  window.addEventListener('hashchange', updateSection);
  return () => window.removeEventListener('hashchange', updateSection);
}
