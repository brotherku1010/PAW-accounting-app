(function (root) {
  'use strict';

  const config = root.PAWConfig;
  const storageKey = 'paw-account-settings-v1:' + config.bootstrapUrl;
  const listeners = new Set();
  let snapshot = null;
  let revision = 0;
  let pending = null;

  function normalize(data) {
    if (!Array.isArray(data?.wallets) || !Array.isArray(data?.cards)) throw new Error('錢包與信用卡設定格式錯誤');

    const wallets = data.wallets.map(wallet => {
      const row = Number(wallet?.row);
      const name = String(wallet?.name ?? '').trim();
      if (!Number.isInteger(row) || row < 2 || !name) throw new Error('錢包設定格式錯誤');
      return Object.freeze({ row, name });
    });
    const cards = data.cards.map(card => {
      const id = String(card?.id ?? '').trim();
      const bank = String(card?.bank ?? '').trim();
      const name = String(card?.name ?? '').trim();
      const role = String(card?.role ?? '').trim();
      if (!id || !bank || !name || !['main', 'supplementary'].includes(role)) throw new Error('信用卡設定格式錯誤');
      return Object.freeze({
        id, bank, name, role,
        active: card.active !== false,
        showInCardholder: role === 'supplementary' && card.showInCardholder === true
      });
    });
    return Object.freeze({ wallets: Object.freeze(wallets), cards: Object.freeze(cards) });
  }

  function read(raw) {
    try { return raw ? normalize(JSON.parse(raw)) : null; }
    catch (_) { return null; }
  }

  try { snapshot = read(root.localStorage.getItem(storageKey)); }
  catch (_) { /* Storage may be unavailable in the current browser context. */ }

  function replace(next) {
    snapshot = next;
    revision++;
    pending = null;
    for (const listener of listeners) {
      try { listener(snapshot); }
      catch (error) { console.warn('設定介面更新失敗', error); }
    }
  }

  function seed(data) {
    const next = normalize(data);
    try { root.localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch (_) { /* Keep the current page's in-memory copy. */ }
    replace(next);
    return snapshot;
  }

  function invalidate() {
    try { root.localStorage.removeItem(storageKey); }
    catch (_) { /* Invalidation still applies to the current page. */ }
    replace(null);
  }

  function get({ refresh = false } = {}) {
    if (!refresh && snapshot) return Promise.resolve(snapshot);
    if (pending) return pending;
    const startedAt = revision;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    const request = (async () => {
      try {
        const response = await config.fetch(config.bootstrapUrl + '?action=getAccountSettings', { signal: controller.signal });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || '無法更新錢包與信用卡設定');
        if (startedAt !== revision) return snapshot || get();
        return seed(result.data || result);
      } catch (error) {
        if (startedAt !== revision) return snapshot || get();
        throw error;
      }
    })().finally(() => {
      clearTimeout(timeout);
      if (pending === request) pending = null;
    });
    pending = request;
    return request;
  }

  root.addEventListener('storage', event => {
    if (event.key === storageKey) replace(read(event.newValue));
  });

  root.PAWSettings = Object.freeze({
    get,
    peek: () => snapshot,
    seed,
    invalidate,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  });
})(window);
