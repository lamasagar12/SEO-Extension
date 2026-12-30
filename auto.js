// Load without opening the toolbar, including on restored tabs.
(() => {
  if (!globalThis.waibaRegions?.isGoogle(location.href)) return;
  const show = () => globalThis.waibaSearch?.mount()?.catch(() => {});
  if (document.body) show();
  else document.addEventListener('DOMContentLoaded', show, { once: true });
})();
