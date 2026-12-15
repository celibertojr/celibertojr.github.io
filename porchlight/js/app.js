/* =============================================================================
   Porchlight — aplicação (protótipo)
   - Só em inglês. Pensado primeiro para celular; no computador vira coluna + mapa.
   - Vale em qualquer lugar dos EUA; cada pessoa vê só um raio de 1 a 5 km em volta dela.
   - Só funciona na época do Halloween (30/10 ao meio-dia até 1/11 à meia-noite); depois apaga tudo.
   - Rota a pé: ruas do OpenStreetMap carregadas na hora + A* (menor caminho) + bússola.
   - Sem servidor por enquanto: tudo fica no próprio aparelho
     (LocalStore). Depois basta trocar por um ApiStore com a mesma interface.
   ========================================================================== */
(function () {
  'use strict';

  const I18N = window.PL_I18N;
  if (!window.L || !I18N) {
    document.body.insertAdjacentHTML('beforeend', '<p class="noscript">The map could not load. Check your connection and reload.</p>');
    return;
  }

  // ---------------------------------------------------------------------------
  // 1. Ícones (SVG em linha) e categorias de casa
  // ---------------------------------------------------------------------------
  const ICONS = {
    candy: '<circle cx="12" cy="12" r="4"/><path d="M8.3 10.4 3.5 7v10l4.8-3.4M15.7 10.4 20.5 7v10l-4.8-3.4"/>',
    decor: '<path d="M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9z"/>',
    haunted: '<path d="M6 20.5V11a6 6 0 0 1 12 0v9.5l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5z"/><path d="M10 10.5v.5M14 10.5v.5"/>',
    teal: '<path d="M12 7.5c-4.4 0-7 2.6-7 6.1s2.6 6.4 7 6.4 7-2.9 7-6.4-2.6-6.1-7-6.1z"/><path d="M12 7.5V4.5M12 7.5c-1.7 2-1.7 10.5 0 12.5M12 7.5c1.7 2 1.7 10.5 0 12.5"/>',
    pets: '<circle cx="6.5" cy="10" r="1.7"/><circle cx="10" cy="6.5" r="1.7"/><circle cx="14" cy="6.5" r="1.7"/><circle cx="17.5" cy="10" r="1.7"/><path d="M12 12c-2.8 0-5 2.6-5 4.7 0 1.5 1.3 2.3 2.7 2.3 1 0 1.5-.5 2.3-.5s1.3.5 2.3.5c1.4 0 2.7-.8 2.7-2.3 0-2.1-2.2-4.7-5-4.7z"/>',
    access: '<circle cx="12" cy="4.5" r="1.7"/><path d="M5 8.5l7 1.4 7-1.4M12 10v4.5l-3.2 5.5M12 14.5l3.2 5.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5 13.4 13.4 8.5 15.5 10.6 10.6Z"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    star: '<path d="M12 3.6l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z"/>',
    camera: '<path d="M4 8h3.2l1.6-2.5h6.4L16.8 8H20v11H4z"/><circle cx="12" cy="13.2" r="3.4"/>',
    up: '<path d="M7 11v9H4v-9zM7 11l4-7c1.3 0 2.3 1.1 2 2.4L12.5 10H18a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7"/>',
    down: '<g transform="rotate(180 12 12)"><path d="M7 11v9H4v-9zM7 11l4-7c1.3 0 2.3 1.1 2 2.4L12.5 10H18a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7"/></g>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.2-3.6 4.3-5.5 8-5.5s6.8 1.9 8 5.5"/>',
    hide: '<path d="M3 3l18 18"/><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 8.5 4 9.5 6-.4.9-1.3 2.2-2.6 3.4M6.6 7.6C4.6 8.9 3.2 10.7 2.5 12c1 2 4.5 6 9.5 6 1.6 0 3-.4 4.3-1"/><path d="M9.9 10a3 3 0 0 0 4.1 4.1"/>'
  };
  const svg = (paths, cls) => `<svg viewBox="0 0 24 24" aria-hidden="true"${cls ? ` class="${cls}"` : ''}>${paths}</svg>`;

  // A ordem aqui é a ordem dos filtros. A primeira categoria de um pin dá a cor dele.
  const CATS = [
    { id: 'candy',   color: '#f07a2b' },
    { id: 'decor',   color: '#a982f2' },
    { id: 'haunted', color: '#e8574f' },
    { id: 'teal',    color: '#2fc4b2' },   // Teal Pumpkin Project: brinde sem comida
    { id: 'pets',    color: '#f28fbb' },
    { id: 'access',  color: '#6aa8ff' }
  ];
  const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));

  // ---------------------------------------------------------------------------
  // 2. Preferências: cookie de 1 ano (plano B: localStorage; plano C: memória)
  // ---------------------------------------------------------------------------
  const COOKIE = 'porchlight_prefs';
  function readCookie(name) {
    try {
      const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
      return m ? decodeURIComponent(m[1]) : null;
    } catch (e) { return null; }          // páginas em sandbox podem bloquear cookies
  }
  function writeCookie(name, value) {
    try {
      const secure = location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
      return readCookie(name) === value;
    } catch (e) { return false; }
  }
  const Prefs = {
    data: { lang: 'en', filters: [], geo: 'ask', intro: false, sort: 'likes' },   // inglês é o padrão
    load() {
      let raw = readCookie(COOKIE);
      if (!raw) { try { raw = localStorage.getItem(COOKIE); } catch (e) { /* sem armazenamento */ } }
      if (raw) { try { Object.assign(this.data, JSON.parse(raw)); } catch (e) { /* cookie corrompido: ignora */ } }
      this.data.lang = 'en';
      if (!['likes', 'near'].includes(this.data.sort)) this.data.sort = 'likes';
      if (!Array.isArray(this.data.filters)) this.data.filters = [];
      this.data.filters = this.data.filters.filter(id => CAT[id]);
      return this.data;
    },
    save() {
      const raw = JSON.stringify(this.data);
      if (!writeCookie(COOKIE, raw)) { try { localStorage.setItem(COOKIE, raw); } catch (e) { /* fica só na memória */ } }
    },
    set(key, value) { this.data[key] = value; this.save(); }
  };

  // ---------------------------------------------------------------------------
  // 3. Dados: casas, votos e conta do dono.
  //    Interface das casas: list(), saved(), add(pin) -> bool, remove(id), vote(id, 'up'|'down').
  //    Interface da conta: current(), signIn({email, name}), signOut().
  //    Quando houver servidor, criar ApiStore e ApiAuth com os mesmos métodos.
  //    NÃO EXISTEM COMENTÁRIOS: o visitante só vota "Gostei" ou "Não gostei".
  // ---------------------------------------------------------------------------
  const PIN_KEY = 'porchlight_pins_v1';
  const VOTE_KEY = 'porchlight_votes_v1';
  const ACCT_KEY = 'porchlight_account_v1';      // conta em uso neste aparelho
  const ACCTS_KEY = 'porchlight_accounts_v1';    // todas as contas já criadas neste aparelho (por e-mail)
  const HOUSES_KEY = 'porchlight_houses_v1';     // casas cadastradas (no site real: tabela no servidor)
  const SEASON_KEY = 'porchlight_season_v1';     // de qual Halloween são os dados guardados
  const DATA_KEYS = [PIN_KEY, VOTE_KEY, ACCT_KEY, ACCTS_KEY, HOUSES_KEY];
  let memoryPins = [], memoryVotes = {}, memoryAcct = null;

  // Modo demonstração (endereço terminado em #demo): casas inventadas, só na memória,
  // marcadas como "Exemplo". Serve para mostrar o site cheio sem dados reais.
  const DEMO = location.hash === '#demo' && Array.isArray(window.PL_DEMO);
  const demoPins = DEMO ? window.PL_DEMO.map(p => ({ ...p, cats: p.cats.slice() })) : [];

  const LocalStore = {
    saved() {                                   // só as casas guardadas neste aparelho
      try { return JSON.parse(localStorage.getItem(PIN_KEY) || '[]'); }
      catch (e) { return memoryPins.slice(); }
    },
    all() { return this.saved().concat(demoPins); },
    list() { return this.all(); },
    update(id, patch) {
      const demo = demoPins.find(p => p.id === id);
      if (demo) { Object.assign(demo, patch); return true; }
      const pins = this.saved(), p = pins.find(x => x.id === id);
      if (!p) return false;
      Object.assign(p, patch);
      return this.write(pins);
    },
    write(pins) {
      try { localStorage.setItem(PIN_KEY, JSON.stringify(pins)); return true; }
      catch (e) {
        // QuotaExceeded (foto grande demais) devolve false para o app tentar sem a foto
        if (e && /quota/i.test(e.name || '')) return false;
        memoryPins = pins; return true;   // sem localStorage: vale só nesta visita
      }
    },
    add(pin) { const pins = this.saved(); pins.push(pin); return this.write(pins); },
    remove(id) {
      const i = demoPins.findIndex(p => p.id === id);
      if (i >= 0) demoPins.splice(i, 1);
      this.write(this.saved().filter(p => p.id !== id));
    },
    // Um voto por aparelho. Tocar de novo no mesmo botão desfaz o voto.
    // No servidor: um voto por aparelho + limite por rede, para evitar votos em massa.
    vote(id, value) {
      const votes = Votes.all();
      const prev = votes[id] || null;
      const next = prev === value ? null : value;
      const apply = p => {
        if (prev === 'up') p.likes = Math.max(0, (p.likes || 0) - 1);
        if (prev === 'down') p.dislikes = Math.max(0, (p.dislikes || 0) - 1);
        if (next === 'up') p.likes = (p.likes || 0) + 1;
        if (next === 'down') p.dislikes = (p.dislikes || 0) + 1;
      };
      const demo = demoPins.find(p => p.id === id);
      if (demo) apply(demo);
      else {
        const pins = this.saved(), p = pins.find(x => x.id === id);
        if (!p) return prev;
        apply(p); this.write(pins);
      }
      if (next) votes[id] = next; else delete votes[id];
      Votes.save(votes);
      return next;
    }
  };
  const Votes = {
    all() { try { return JSON.parse(localStorage.getItem(VOTE_KEY) || '{}'); } catch (e) { return { ...memoryVotes }; } },
    save(v) { try { localStorage.setItem(VOTE_KEY, JSON.stringify(v)); } catch (e) { memoryVotes = v; } },
    of(id) { return this.all()[id] || null; }
  };
  // Conta do dono: nome do proprietário, e-mail e a casa (endereço + ponto no mapa).
  // Nome e endereço ficam só na conta: nunca aparecem no site.
  //   house.halloween: null = ainda não respondeu, true = abóbora no mapa, false = sem abóbora
  // O cadastro só acrescenta a abóbora: não esconde nem bloqueia nada. Assim um cadastro
  // falso não consegue tirar a casa de ninguém do mapa.
  // No site real o acesso será por link enviado ao e-mail (sem senha).
  // Neste protótipo nenhum e-mail é enviado e a conta fica só no aparelho.
  const LocalAuth = {
    stored() {                                   // a conta guardada, mesmo depois de sair
      try { return JSON.parse(localStorage.getItem(ACCT_KEY) || 'null'); } catch (e) { return memoryAcct; }
    },
    all() { try { return JSON.parse(localStorage.getItem(ACCTS_KEY) || '{}'); } catch (e) { return {}; } },
    save(acct) {
      try {
        localStorage.setItem(ACCT_KEY, JSON.stringify(acct));
        const m = this.all(); m[acct.email] = acct;            // criar outra conta não apaga esta
        localStorage.setItem(ACCTS_KEY, JSON.stringify(m));
      } catch (e) { memoryAcct = acct; }
      return acct;
    },
    current() { const a = this.stored(); return a && !a.signedOut ? a : null; },
    find(email) { return this.all()[email] || (this.stored() && this.stored().email === email ? this.stored() : null); },
    newId() { return 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); },
    // Cadastro simples (só e-mail): dá direito a colocar pins
    join(email) {
      const prev = this.find(email);
      if (prev) { prev.signedOut = false; return this.save(prev); }
      return this.save({ id: this.newId(), email, type: 'member', created: new Date().toISOString() });
    },
    // Cadastro do dono: nome, e-mail e a casa. Quem já é membro vira dono (mesma conta, mesmos pins).
    register({ name, email, address, homeType, unit, lat, lng }) {
      const prev = this.find(email);
      const acct = this.save({ ...(prev || {}), id: prev ? prev.id : this.newId(), email, name, type: 'owner', signedOut: false,
        created: (prev && prev.created) || new Date().toISOString(),
        house: { address, homeType: homeType || 'house', unit: unit || '',
                 lat: +lat.toFixed(6), lng: +lng.toFixed(6), halloween: null } });
      Houses.put(acct);
      return acct;
    },
    signIn(email) {
      const a = this.all()[email] || (this.stored() && this.stored().email === email ? this.stored() : null);
      if (!a) return null;
      a.signedOut = false;
      return this.save(a);
    },
    update(fn) { const a = this.current(); if (!a) return null; fn(a); return this.save(a); },
    signOut() { const a = this.stored(); if (a) { a.signedOut = true; this.save(a); } },
    // Excluir a conta: some do aparelho e da lista de casas (no site real, apagada do servidor)
    remove() {
      const a = this.stored(); if (!a) return;
      try {
        const m = this.all(); delete m[a.email];
        localStorage.setItem(ACCTS_KEY, JSON.stringify(m));
        localStorage.removeItem(ACCT_KEY);
      } catch (e) { /* ok */ }
      memoryAcct = null;
      Houses.drop(a.id);
    }
  };

  // Casas cadastradas por todas as contas. Impede dois donos na mesma casa mesmo quando
  // o primeiro respondeu "Agora não" (e por isso ainda não tem abóbora).
  // Mesma casa = mesmo endereço, ou pontos a menos de OWNER_MIN_M metros.
  const normAddr = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,#]/g, ' ').replace(/\b(street)\b/g, 'st').replace(/\b(avenue)\b/g, 'ave').replace(/\b(drive)\b/g, 'dr')
    .replace(/\b(road)\b/g, 'rd').replace(/\b(boulevard)\b/g, 'blvd').replace(/\b(lane)\b/g, 'ln').replace(/\b(court)\b/g, 'ct')
    .replace(/\b(circle)\b/g, 'cir').replace(/\b(place)\b/g, 'pl').replace(/\s+/g, ' ').trim();
  const Houses = {
    all() { try { return JSON.parse(localStorage.getItem(HOUSES_KEY) || '[]'); } catch (e) { return []; } },
    write(list) { try { localStorage.setItem(HOUSES_KEY, JSON.stringify(list)); } catch (e) { /* ok */ } },
    put(a) { this.write(this.all().filter(h => h.accountId !== a.id).concat([{ accountId: a.id, addr: normAddr(a.house.address),
      unit: normAddr(a.house.unit), multi: a.house.homeType !== 'house', lat: a.house.lat, lng: a.house.lng }])); },
    drop(accountId) { this.write(this.all().filter(h => h.accountId !== accountId)); },
    // Mesma casa = mesmo endereço (e mesma unidade, em sobrado ou apartamento) ou, para casas
    // comuns, pontos a menos de OWNER_MIN_M. Num prédio, unidades diferentes podem ter dono cada uma.
    // Quem registra primeiro controla a casa.
    // Sobrado/apartamento: sem regra de distância; só o mesmo endereço e a mesma unidade é a mesma casa.
    // Casa comum: mesmo endereço, ou a menos de OWNER_MIN_M de outra casa comum.
    takenBy(addr, pt, myId, multi, unit) {
      const n = normAddr(addr), u = normAddr(unit);
      return this.all().find(h => {
        if (h.accountId === myId) return false;
        if (multi || h.multi) return !!n && h.addr === n && (h.unit || '') === u;
        return (n && h.addr === n) || meters(h, pt) < OWNER_MIN_M;
      }) || null;
    }
  };
  const Store = LocalStore;
  const Auth = LocalAuth;
  // Distâncias de "mesma casa". Sobrados geminados ficam a ~6-8 m um do outro, então
  // donos diferentes podem ficar a partir de 3 m (com endereços diferentes).
  const OWNER_MIN_M = 3;                         // dois donos: mesma casa abaixo disso (ou mesmo endereço)
  const SAME_SPOT_M = 6;                         // nenhum marcador novo a menos disso de outro
  const MATCH_M = 10;                            // alfinete de visitante até 10 m vira a abóbora do dono
  const OWN_HOUSE_M = 10;                         // o dono não coloca pin a menos disso da própria casa
  const isMine = p => { const a = Auth.current(); return !!(a && p.ownerId === a.id); };
  // Tipo da casa: 'owner' (dono cadastrado) ou 'community' (sugerida por visitante)
  const isOwnerPin = p => p.kind === 'owner' || (!p.kind && (!!p.ownerId || !!p.mine));
  const hasHouse = a => !!(a && a.house && typeof a.house.lat === 'number');
  const myPin = a => (a ? Store.all().find(p => isOwnerPin(p) && p.ownerId === a.id) : null);
  // Alfinete de visitante colocado na casa (para virar a abóbora do dono)
  // O alfinete de visitante mais próximo da casa (até MATCH_M), para virar a abóbora do dono
  const nearSuggestion = pt => Store.all().filter(p => !isOwnerPin(p) && meters(p, pt) < MATCH_M)
    .sort((a, b) => meters(a, pt) - meters(b, pt))[0];
  const isMySuggestion = p => { const a = Auth.current(); return !isOwnerPin(p) && !!a && p.createdBy === a.id; };

  // ---- Cota de pins: 4 para toda conta; +4 enquanto um pin seu estiver no Top 5 (máximo 8).
  // Se o pin sai do Top 5, o bônus some, mas os pins já colocados continuam no mapa.
  const PIN_BASE = 4, PIN_BONUS = 4;
  const score = p => (p.likes || 0) - (p.dislikes || 0);       // melhor avaliada = curtidas menos "não gostei"
  function ranking() {
    return Store.list()
      .sort((a, b) => score(b) - score(a) || (b.likes || 0) - (a.likes || 0) || String(a.created || a.id).localeCompare(String(b.created || b.id)));
  }
  // Top 5: as mais bem avaliadas que estão recebendo visitas (com pelo menos 1 curtida)
  const top5 = () => ranking().filter(p => !isOff(p) && (p.likes || 0) > 0).slice(0, 5);
  const myPins = a => (a ? Store.all().filter(p => !isOwnerPin(p) && p.createdBy === a.id) : []);
  const hasTopBonus = a => { const ids = new Set(top5().map(p => p.id)); return myPins(a).some(p => ids.has(p.id)); };
  const pinAllowance = a => PIN_BASE + (hasTopBonus(a) ? PIN_BONUS : 0);
  const pinsLeft = a => Math.max(0, pinAllowance(a) - myPins(a).length);
  // Ex.: "2 of 4 pins used". Quem perdeu o bônus pode ter mais pins do que o limite atual.
  const pinsText = a => { const used = myPins(a).length, max = pinAllowance(a);
    return used > max ? t('pinsOver', { used, max }) : t('pinsUsed', { used, max }); };

  // ---------------------------------------------------------------------------
  // 4. Estado e referências de elementos
  // ---------------------------------------------------------------------------
  const state = {
    lang: 'en',
    view: 'home', arg: null,
    me: null,               // {lat, lng, acc}
    watchId: null,
    lastListAt: null,       // posição usada na última ordenação da lista
    noTiles: false,
    draft: null,            // casa sendo adicionada
    armedRemove: null,
    selected: null
  };
  const $ = sel => document.querySelector(sel);
  const el = {
    map: $('#map'), chips: $('#chips'), sheet: $('#sheet'), body: $('#sheet-body'),
    handle: $('#sheet-handle'), locate: $('#btn-locate'), cross: $('#crosshair'),
    toast: $('#toast'), about: $('#btn-about'), topbar: $('#topbar')
  };
  const isDesktop = () => window.matchMedia('(min-width: 900px)').matches;
  const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

  // ---------------------------------------------------------------------------
  // 5. Utilidades: tradução, escape, formatos, geometria
  // ---------------------------------------------------------------------------
  function t(key, vars) {
    const s = I18N.en[key] ?? key;
    const v = Object.assign({ year: SEASON.year }, vars);
    return s.replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m));
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const locale = () => (state.lang === 'pt' ? 'pt-BR' : 'en-US');

  function fmtTime(hhmm) {
    const [h, m] = String(hhmm || '00:00').split(':').map(Number);
    return new Intl.DateTimeFormat(locale(), { hour: 'numeric', minute: '2-digit' }).format(new Date(2027, 9, 31, h, m));
  }
  // Inglês em milhas/pés (público dos EUA); português em km/m
  function fmtDist(m) {
    if (state.lang === 'pt') {
      return m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m`
                      : `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: m < 10000 ? 1 : 0 })} km`;
    }
    const mi = m / 1609.344;
    return mi < 0.1 ? `${Math.max(10, Math.round(m * 3.28084 / 10) * 10)} ft`
                    : `${mi.toLocaleString('en-US', { maximumFractionDigits: mi < 10 ? 1 : 0 })} mi`;
  }
  function meters(a, b) {
    const R = 6371000, r = Math.PI / 180;
    const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function inRing(lat, lng, R) {                 // ray casting. R = [[lat, lng], ...]
    let c = false;
    for (let i = 0, j = R.length - 1; i < R.length; j = i++) {
      const yi = R[i][0], xi = R[i][1], yj = R[j][0], xj = R[j][1];
      if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  // Vale qualquer lugar dos EUA (contorno simplificado do Census em js/us.js)
  const US = ((window.PL_US && window.PL_US.rings) || []).map(r => {
    let s = 90, w = 180, n = -90, e = -180;
    for (const [y, x] of r) { s = Math.min(s, y); n = Math.max(n, y); w = Math.min(w, x); e = Math.max(e, x); }
    return { r, s, w, n, e };
  });
  const inUS = (lat, lng) => !US.length || US.some(b => lat >= b.s && lat <= b.n && lng >= b.w && lng <= b.e && inRing(lat, lng, b.r));

  // Área de cada pessoa: um raio de 1 a 5 km em volta dela (ou do meio do mapa, se a
  // localização estiver desligada). O mapa, as listas e o Top 5 mostram só o que está dentro.
  const RADII = [1, 2, 3, 4, 5];
  const areaKm = () => (RADII.includes(Prefs.data.radius) ? Prefs.data.radius : (DEMO ? 5 : 3));
  const areaCenter = () => state.me || state.mapCenter || null;
  const inArea = p => { const c = areaCenter(); return !c || meters(c, p) <= areaKm() * 1000; };

  // Época do Halloween (hora do aparelho): abre 12 h antes (30/10, 12h) e fecha 24 h depois
  // do dia 31 (2/11, 0h). Fora disso não se adiciona nada e, depois do fechamento, tudo é apagado.
  // ?now=AAAA-MM-DDTHH:MM no endereço simula outra data (testes e demonstração).
  function nowDate() {
    const q = new URLSearchParams(location.search).get('now');
    const d = q ? new Date(q) : new Date();
    return isNaN(d) ? new Date() : d;
  }
  function seasonOf(d) {
    const mk = y => ({ year: y, open: new Date(y, 9, 30, 12, 0), close: new Date(y, 10, 2, 0, 0), night: new Date(y, 9, 31, 12, 0) });
    const s = mk(d.getFullYear());
    return d >= s.close ? mk(d.getFullYear() + 1) : s;
  }
  const SEASON = seasonOf(nowDate());
  const isOpen = () => DEMO || (nowDate() >= SEASON.open && nowDate() < SEASON.close);

  // Pôr do sol no dia 31 no lugar da área (fórmula simplificada da NOAA)
  function sunsetAt(lat, lng, day) {
    const r = Math.PI / 180, start = Date.UTC(day.getFullYear(), 0, 1);
    const n = Math.floor((Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) - start) / 864e5) + 1;
    const g = 2 * Math.PI / 365 * (n - 1);
    const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
      + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const x = Math.cos(90.833 * r) / (Math.cos(lat * r) * Math.cos(decl)) - Math.tan(lat * r) * Math.tan(decl);
    if (x < -1 || x > 1) return null;                        // sol não se põe (Alasca)
    const min = 720 - 4 * (lng - Math.acos(x) / r) - eq;      // minutos depois da meia-noite UTC
    return new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) + min * 60000);
  }

  // ---------------------------------------------------------------------------
  // 5b. Rota a pé: malha de ruas do Census (js/streets.js) + A* (menor caminho)
  // ---------------------------------------------------------------------------
  // Rumo de a até b, em graus a partir do norte (0 = norte, 90 = leste)
  function bearing(a, b) {
    const r = Math.PI / 180, y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r);
    const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
    return (Math.atan2(y, x) / r + 360) % 360;
  }
  const P = n => ({ lat: n[0], lng: n[1] });

  // Ruas vêm do OpenStreetMap (Overpass API), só do retângulo em volta do trajeto, na hora
  // da rota. Assim a rota funciona em qualquer cidade dos EUA sem guardar mapa no site.
  // Rodovias e vias privadas ficam de fora (não se anda a pé nelas).
  const OVERPASS = 'https://overpass-api.de/api/interpreter';
  const WALK = 'residential|living_street|service|unclassified|tertiary|tertiary_link|secondary|secondary_link|primary|primary_link|footway|path|pedestrian|steps|cycleway|track';
  const graphCache = new Map();
  function buildGraph(elements) {
    const nodes = [], idx = new Map(), names = [''], nameIdx = new Map([['', 0]]);
    const node = (lat, lng) => { const k = lat.toFixed(7) + ',' + lng.toFixed(7);     // mesma posição = mesmo cruzamento
      if (!idx.has(k)) { idx.set(k, nodes.length); nodes.push([lat, lng]); } return idx.get(k); };
    const edges = [];
    for (const el of elements || []) {
      if (el.type !== 'way' || !el.geometry) continue;
      const nm = (el.tags && el.tags.name) || '';
      if (!nameIdx.has(nm)) { nameIdx.set(nm, names.length); names.push(nm); }
      const ids = el.geometry.map(g => node(g.lat, g.lon));
      for (let k = 1; k < ids.length; k++) if (ids[k] !== ids[k - 1]) edges.push([ids[k - 1], ids[k], nameIdx.get(nm)]);
    }
    const n = nodes.length, adj = Array.from({ length: n }, () => []);
    for (const [a, b, nm] of edges) { const d = meters(P(nodes[a]), P(nodes[b])); adj[a].push([b, d, nm]); adj[b].push([a, d, nm]); }
    // Componentes ligados: o encaixe usa só a malha principal (evita ilhas, como estacionamentos)
    const comp = new Int32Array(n).fill(-1); let main = -1, mainSize = 0;
    for (let i = 0, c = 0; i < n; i++) {
      if (comp[i] >= 0) continue;
      let size = 0; const stack = [i]; comp[i] = c;
      while (stack.length) { const u = stack.pop(); size++; for (const [v] of adj[u]) if (comp[v] < 0) { comp[v] = c; stack.push(v); } }
      if (size > mainSize) { mainSize = size; main = c; }
      c++;
    }
    return { nodes, adj, names, comp, main };
  }
  async function loadStreets(a, b) {
    const pad = 0.004;                                   // ~400 m de folga em volta do trajeto
    const box = [Math.min(a.lat, b.lat) - pad, Math.min(a.lng, b.lng) - pad, Math.max(a.lat, b.lat) + pad, Math.max(a.lng, b.lng) + pad].map(x => x.toFixed(4));
    const key = box.join(',');
    if (graphCache.has(key)) return graphCache.get(key);
    const q = `[out:json][timeout:25];way["highway"~"^(${WALK})$"]["access"!~"^(private|no)$"]["foot"!="no"](${key});out geom tags;`;
    const res = await fetch(OVERPASS, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) });
    if (!res.ok) throw new Error('overpass ' + res.status);
    const G = buildGraph((await res.json()).elements);
    graphCache.set(key, G);
    return G;
  }

  // Nó da malha principal mais perto do ponto
  function nearestNode(G, pt) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < G.nodes.length; i++) {
      if (G.comp[i] !== G.main) continue;
      const d = meters(pt, P(G.nodes[i]));
      if (d < bd) { bd = d; best = i; }
    }
    return { i: best, d: bd };
  }

  // A*: menor caminho na malha. Custo = metros; heurística = distância em linha reta (nunca
  // superestima, então o caminho achado é o menor). Fila de prioridade = heap binário.
  function shortestPath(G, s, goal) {
    const N = G.nodes, n = N.length, gp = P(N[goal]);
    const g = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
    const heap = [];                                   // [f, nó]
    const push = (f, v) => { heap.push([f, v]); let i = heap.length - 1;
      while (i > 0) { const pa = (i - 1) >> 1; if (heap[pa][0] <= heap[i][0]) break; [heap[pa], heap[i]] = [heap[i], heap[pa]]; i = pa; } };
    const pop = () => { const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let i = 0;
        for (;;) { const l = 2 * i + 1, r = l + 1; let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } }
      return top; };
    g[s] = 0; push(meters(P(N[s]), gp), s);
    while (heap.length) {
      const [, u] = pop();
      if (done[u]) continue;
      if (u === goal) break;
      done[u] = 1;
      for (const [v, w] of G.adj[u]) {
        const ng = g[u] + w;
        if (ng < g[v]) { g[v] = ng; prev[v] = u; push(ng + meters(P(N[v]), gp), v); }
      }
    }
    if (!isFinite(g[goal])) return null;
    const path = []; for (let v = goal; v >= 0; v = prev[v]) path.push(v);
    return path.reverse();
  }
  const edgeName = (G, a, b) => { const e = G.adj[a].find(([v]) => v === b); return e ? G.names[e[2]] : ''; };

  // Rota completa: do ponto da pessoa até a casa, com as curvas para as instruções.
  // Devolve { error } quando não dá (longe demais, sem internet, sem caminho).
  const MAX_WALK_M = 8000;
  async function buildRoute(from, to) {
    if (meters(from, to) > MAX_WALK_M) return { error: 'far' };
    let G;
    try { G = await loadStreets(from, to); } catch (e) { return { error: 'offline' }; }
    const s = nearestNode(G, from), e = nearestNode(G, to);
    if (s.i < 0 || e.i < 0) return { error: 'none' };
    const path = shortestPath(G, s.i, e.i);
    if (!path) return { error: 'none' };
    const pts = [from, ...path.map(i => P(G.nodes[i])), to];
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + meters(pts[i - 1], pts[i]));
    const steps = [];                                   // curvas: mudança de rumo de mais de 35°
    for (let k = 1; k < path.length - 1; k++) {
      const a = P(G.nodes[path[k - 1]]), b = P(G.nodes[path[k]]), c = P(G.nodes[path[k + 1]]);
      const turn = ((bearing(b, c) - bearing(a, b) + 540) % 360) - 180;   // negativo = esquerda
      const nameIn = edgeName(G, path[k - 1], path[k]), nameOut = edgeName(G, path[k], path[k + 1]);
      if (Math.abs(turn) > 35 && (nameIn !== nameOut || Math.abs(turn) > 60)) {
        steps.push({ idx: k + 1, at: cum[k + 1], dir: turn < 0 ? 'left' : 'right', sharp: Math.abs(turn) > 120, name: nameOut });
      }
    }
    return { pts, cum, total: cum[cum.length - 1], steps, nodes: path.length };
  }

  // ---------------------------------------------------------------------------
  // 6. Mapa
  // ---------------------------------------------------------------------------
  const US_VIEW = { center: [39.5, -98.35], zoom: 4 };
  const map = L.map(el.map, { zoomControl: false, zoomSnap: 0.5, minZoom: 3, maxZoom: 19, worldCopyJump: true });
  L.control.zoom({ position: 'topright' }).addTo(map);     // só aparece no computador (CSS)
  map.attributionControl.setPrefix(false);
  map.attributionControl.setPosition('bottomleft');         // à direita fica o botão de localização

  // Mapa de ruas escuro (CARTO sobre OpenStreetMap). Atribuição obrigatória.
  const tiles = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    subdomains: 'abcd', maxZoom: 20,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
  }).addTo(map);

  // Se nenhum bloco de mapa carregar (ex.: prévia que bloqueia imagens externas),
  // mostra só o contorno da cidade e avisa na folha.
  let tilesOk = 0, tilesBad = 0;
  tiles.on('tileload', () => { tilesOk++; if (state.noTiles) setNoTiles(false); });   // rede lenta: volta ao normal
  tiles.on('tileerror', () => { tilesBad++; if (tilesBad >= 4 && tilesOk === 0) setNoTiles(true); });
  setTimeout(() => { if (tilesOk === 0) setNoTiles(true); }, 8000);
  function setNoTiles(on) {
    if (state.noTiles === on) return;
    state.noTiles = on;
    document.body.classList.toggle('no-tiles', on);
    if (state.view === 'home' || state.view === 'about') render();
  }

  // A área da pessoa: círculo em luz de varanda; fora dele fica escurecido
  const areaLayer = L.layerGroup().addTo(map);
  function drawArea() {
    areaLayer.clearLayers();
    const c = areaCenter(); if (!c) return;
    const ring = Array.from({ length: 72 }, (_, k) => {           // círculo como polígono (para o "buraco")
      const a = k * 5 * Math.PI / 180, d = areaKm() * 1000 / 6371000;
      const lat = Math.asin(Math.sin(c.lat * Math.PI / 180) * Math.cos(d) + Math.cos(c.lat * Math.PI / 180) * Math.sin(d) * Math.cos(a));
      const lng = c.lng * Math.PI / 180 + Math.atan2(Math.sin(a) * Math.sin(d) * Math.cos(c.lat * Math.PI / 180), Math.cos(d) - Math.sin(c.lat * Math.PI / 180) * Math.sin(lat));
      return [lat * 180 / Math.PI, lng * 180 / Math.PI];
    });
    L.polygon([[[85, -180], [85, 180], [-85, 180], [-85, -180]], ring], { stroke: false, fillColor: '#0c0911', fillOpacity: 0.5, interactive: false }).addTo(areaLayer);
    L.polygon(ring, { color: '#ffb547', weight: 2, opacity: 0.85, fill: false, interactive: false }).addTo(areaLayer);
  }
  // Sem localização, a área acompanha o meio do mapa
  map.on('moveend', () => {
    if (state.me || state.view === 'add1' || state.view === 'route') return;
    const c = map.getCenter(); state.mapCenter = { lat: c.lat, lng: c.lng };
    drawArea(); renderPins();
    if (state.view === 'home') render();
  });

  const pinsLayer = L.layerGroup().addTo(map);
  const meLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);   // rota a pé desenhada no mapa
  const markers = new Map();   // id -> marcador (para destacar o selecionado)

  // ---------------------------------------------------------------------------
  // Marcadores das casas
  //  - Casa do DONO (conta cadastrada): abóbora acesa (jack-o'-lantern).
  //  - Casa SUGERIDA por visitante: alfinete com cabeça de abóbora, menor e sem rosto.
  //  Os dois crescem um pouco a cada curtida (escala logarítmica: as primeiras
  //  curtidas contam mais) e PEGAM FOGO ao chegar em FIRE_AT curtidas.
  // ---------------------------------------------------------------------------
  const FIRE_AT = 100;                       // curtidas para a abóbora pegar fogo
  const GROW_MAX = 0.5;                      // cresce até +50% do tamanho base
  const growth = likes => 1 + GROW_MAX * Math.min(1, Math.log1p(Math.max(0, likes || 0)) / Math.log1p(FIRE_AT));
  // Luz apagada: o dono avisou que não está mais recebendo visitas.
  // A abóbora continua no mapa (com o tamanho das curtidas), mas cinza e sem fogo.
  const isOff = p => isOwnerPin(p) && !!p.lightOff;
  const onFire = p => !isOff(p) && (p.likes || 0) >= FIRE_AT;

  const PUMPKIN_SVG = `<svg class="pk-svg" viewBox="0 0 36 36" aria-hidden="true">
    <path d="M18.5 9.5c0-2.2.6-4 2.3-5.2" stroke="#7a9a3c" stroke-width="2.6" stroke-linecap="round" fill="none"/>
    <ellipse cx="11.5" cy="20.5" rx="7" ry="9" fill="#d9661f" stroke="#3a1c08" stroke-width=".8"/>
    <ellipse cx="24.5" cy="20.5" rx="7" ry="9" fill="#d9661f" stroke="#3a1c08" stroke-width=".8"/>
    <ellipse cx="18" cy="20.5" rx="8" ry="10" fill="#f08a2e" stroke="#3a1c08" stroke-width=".8"/>
    <path class="pk-face" d="M9 20.5 12 16.5 15 20.5ZM21 20.5 24 16.5 27 20.5ZM16.7 22.6 18 20.9 19.3 22.6ZM10 24H26L24.4 27.2 22 25.8 20 27.6 18 25.8 16 27.6 14 25.8 11.6 27.2Z" fill="#ffd47a"/>
  </svg>`;
  // Alfinete: agulha fina + cabeça de abóbora simples (sem rosto). A ponta da agulha marca a casa.
  const PUSHPIN_SVG = `<svg class="pk-svg" viewBox="0 0 24 44" aria-hidden="true">
    <path d="M12 43.6 10.8 20.5h2.4z" fill="#d9d3e6"/>
    <path d="M12 43.6V20.5" stroke="#8d86a0" stroke-width=".6"/>
    <path d="M12.4 4.8c0-1.6.5-2.9 1.9-3.8" stroke="#7a9a3c" stroke-width="2.2" stroke-linecap="round" fill="none"/>
    <ellipse cx="12" cy="12.6" rx="10.5" ry="8.2" fill="#e57d2c" stroke="#3a1c08" stroke-width=".8"/>
    <path d="M12 4.6v16M6.4 5.9c-1.7 3.9-1.7 9.4 0 13.3M17.6 5.9c1.7 3.9 1.7 9.4 0 13.3" stroke="#a9501a" stroke-width="1.2" fill="none"/>
  </svg>`;
  const FIRE_SVG = `<svg viewBox="0 0 36 36" aria-hidden="true">
    <path class="fl fl-a" d="M18 1c2.4 5.4 9 8.6 9 16.4a9 9 0 0 1-18 0c0-4.6 2.4-6.8 3.6-10 1.1 3.2 3.2 4.4 3.2 4.4 0-4.4-.3-7.7 2.2-10.8z" fill="#ff5a1f"/>
    <path class="fl fl-b" d="M18 8c1.6 3.6 6 5.8 6 10.6a6 6 0 0 1-12 0c0-3 1.6-4.6 2.4-6.7.8 2.1 2.1 2.9 2.1 2.9 0-2.9 0-4.7 1.5-6.8z" fill="#ff9a1f"/>
    <path class="fl fl-c" d="M18 14c1 2.2 3.4 3.6 3.4 6.4a3.4 3.4 0 0 1-6.8 0c0-1.9 1.4-3.6 3.4-6.4z" fill="#ffe27a"/>
  </svg>`;

  // Monta o marcador e devolve o HTML com largura e altura (para a âncora do Leaflet)
  function markerHTML(p, lighting) {
    const owner = isOwnerPin(p), fire = onFire(p), g = growth(p.likes);
    const color = (CAT[p.cats[0]] || { color: '#ffb547' }).color;
    const w = Math.round((owner ? 34 : 22) * g);                    // largura do corpo
    const bodyH = owner ? w : Math.round(w * 44 / 24);              // o alfinete é mais alto
    const headY = owner ? 0.55 * w : (12.6 / 44) * bodyH;           // centro da abóbora
    const fireW = fire ? Math.round(w * (owner ? 1.05 : 1.15)) : 0;
    const extra = fire ? Math.max(0, Math.round(fireW - headY)) : 0; // espaço acima para as chamas
    const h = bodyH + extra;
    const dot = owner ? `right:-3px;top:${extra + bodyH - 11}px` : `left:${w - 5}px;top:${extra + Math.round(headY)}px`;
    const cls = ['pk', owner ? 'pk-owner' : 'pk-pin', fire ? 'pk-fire' : '', isOff(p) ? 'pk-off' : '',
      state.selected === p.id ? 'is-selected' : '', lighting ? 'lighting' : ''].join(' ');
    const html = `<div class="${cls}" style="width:${w}px;height:${h}px;--c:${color}">
      ${fire ? `<div class="pk-flame" style="width:${fireW}px;height:${fireW}px;left:${Math.round((w - fireW) / 2)}px">${FIRE_SVG}</div>` : ''}
      <div class="pk-body" style="top:${extra}px;width:${w}px;height:${bodyH}px">${owner ? PUMPKIN_SVG : PUSHPIN_SVG}</div>
      <span class="pk-dot" style="${dot}"></span>
    </div>`;
    return { html, w, h };
  }
  function pinIcon(p, lighting) {
    const m = markerHTML(p, lighting);
    return L.divIcon({ className: 'pk-icon', html: m.html, iconSize: [m.w, m.h], iconAnchor: [m.w / 2, m.h - 1] });
  }
  // Ícone pequeno para a lista e a legenda
  const miniIcon = p => `<span class="mini-pk${isOwnerPin(p) ? ' is-owner' : ''}${isOff(p) ? ' is-off' : ''}">${isOwnerPin(p) ? PUMPKIN_SVG : PUSHPIN_SVG}</span>`;
  // Casas não têm nome (evita nomes pejorativos): o título é só o tipo, e p.title é ignorado
  // mesmo que venha preenchido de algum dado antigo.
  // Sem rótulos: abóbora = casa registrada pelo dono; alfinete = casa marcada por alguém
  const pinTitle = p => (isOwnerPin(p) ? t('ownerHouse') : t('suggestedHouse'));
  // Título do marcador (leitor de tela e dica do mouse): tipo, categorias, curtidas e luz
  const markerTitle = p => [pinTitle(p), p.cats.map(c => t('cat_' + c)).join(', '),
    ((p.likes || 0) === 1 ? t('likes1') : t('likesN', { n: p.likes || 0 })), isOff(p) ? t('legendOff') : ''].filter(Boolean).join('. ');


  function activeFilters() { return new Set(Prefs.data.filters); }
  function visiblePins() {
    const f = activeFilters();
    return Store.list().filter(p => inArea(p) && (f.size === 0 || p.cats.some(c => f.has(c))));
  }

  function renderPins(lighting) {
    pinsLayer.clearLayers();
    for (const [id, m] of markers) if (m.options.kind === 'pin') markers.delete(id);
    for (const p of visiblePins()) {
      // as mais curtidas ficam por cima das outras
      const m = L.marker([p.lat, p.lng], { icon: pinIcon(p, lighting), kind: 'pin', title: markerTitle(p), keyboard: true, riseOnHover: true,
        zIndexOffset: Math.min(p.likes || 0, 900) + (isOwnerPin(p) ? 100 : 0) })
        .on('click', () => openDetail('pin', p.id));
      m.addTo(pinsLayer);
      markers.set(p.id, m);
    }
  }
  function select(id) {
    state.selected = id;
    renderPins(false);
  }

  // ---------------------------------------------------------------------------
  // 7. Localização do aparelho
  // ---------------------------------------------------------------------------
  function setMe(pos) {
    state.me = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy || 30 };
    meLayer.clearLayers();
    L.circle([state.me.lat, state.me.lng], { radius: Math.min(state.me.acc, 300), color: '#6aa8ff', weight: 1, fillColor: '#6aa8ff', fillOpacity: 0.12, interactive: false }).addTo(meLayer);
    L.circleMarker([state.me.lat, state.me.lng], { radius: 8, color: '#f1e9dc', weight: 3, fillColor: '#3d8bff', fillOpacity: 1, interactive: false }).addTo(meLayer);
    el.locate.classList.add('has-fix');
    drawArea();
    // Reordena a lista "perto de mim" só quando a pessoa andou uns 25 m
    if (state.view === 'home' && (!state.lastListAt || meters(state.lastListAt, state.me) > 25)) render();
    if (state.view === 'route') onRouteMove();
  }

  function startWatch() {
    if (state.watchId !== null || !navigator.geolocation || !navigator.geolocation.watchPosition) return;
    try {
      state.watchId = navigator.geolocation.watchPosition(setMe, () => {}, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
    } catch (e) { state.watchId = null; }
  }
  function stopWatch() {
    if (state.watchId !== null) { try { navigator.geolocation.clearWatch(state.watchId); } catch (e) { /* ok */ } }
    state.watchId = null;
  }
  // Economiza bateria: para de acompanhar quando a aba fica em segundo plano
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopWatch();
    else if (state.me && Prefs.data.geo === 'yes') startWatch();
  });

  // Pede a posição. Resolve com {lat,lng} ou null. Tem tempo-limite próprio porque
  // alguns ambientes ignoram o pedido em silêncio.
  function locate({ fly = true, quiet = false, zoom = 17 } = {}) {
    if (!('geolocation' in navigator)) { if (!quiet) toast(t('geoUnsupported')); return Promise.resolve(null); }
    el.locate.classList.add('busy');
    return new Promise(resolve => {
      let done = false;
      const finish = val => { if (done) return; done = true; el.locate.classList.remove('busy'); resolve(val); };
      const guard = setTimeout(() => { if (!quiet) toast(t('geoUnavailable')); finish(null); }, 15000);
      try {
        navigator.geolocation.getCurrentPosition(pos => {
          clearTimeout(guard);
          setMe(pos);
          Prefs.set('geo', 'yes');
          startWatch();
          if (fly) focusPoint([state.me.lat, state.me.lng], zoom);
          if (!inUS(state.me.lat, state.me.lng) && !quiet) toast(t('geoOutsideUS'));
          renderPins(); if (state.view === 'home') render();
          finish(state.me);
        }, err => {
          clearTimeout(guard);
          if (!quiet) toast(err && err.code === 1 ? t('geoDenied') : t('geoUnavailable'));
          if (err && err.code === 1) Prefs.set('geo', 'no');
          finish(null);
        }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
      } catch (e) {
        clearTimeout(guard);
        if (!quiet) toast(t('geoUnavailable'));
        finish(null);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // 8. Área visível do mapa, mira e enquadramento
  //    No celular a barra de cima e a folha cobrem parte do mapa.
  // ---------------------------------------------------------------------------
  function visibleBox() {
    const r = el.map.getBoundingClientRect();
    let top = 0, bottom = r.height;
    if (!isDesktop()) {
      top = Math.max(0, el.chips.getBoundingClientRect().bottom - r.top);
      bottom = Math.min(bottom, el.sheet.getBoundingClientRect().top - r.top);
    }
    return { top, bottom, width: r.width, height: r.height, left: r.left, mapTop: r.top };
  }
  function crossPoint() {
    const v = visibleBox();
    return L.point(v.width / 2, (v.top + v.bottom) / 2 + 22);   // +22: a ponta do pin fica no centro
  }
  function positionCrosshair() {
    if (!document.body.classList.contains('adding')) return;
    const v = visibleBox(), p = crossPoint();
    el.cross.style.left = (v.left + p.x) + 'px';
    el.cross.style.top = (v.mapTop + p.y) + 'px';
  }
  // Centraliza um ponto na parte visível do mapa (ou embaixo da mira)
  function focusPoint(latlng, zoom) {
    const v = visibleBox();
    const target = document.body.classList.contains('adding') ? crossPoint() : L.point(v.width / 2, (v.top + v.bottom) / 2);
    const z = zoom || map.getZoom();
    const offset = L.point(v.width / 2, v.height / 2).subtract(target);
    const center = map.unproject(map.project(latlng, z).add(offset), z);
    map.setView(center, z, { animate: true });
  }
  // Vista inicial: casas da demonstração, a área da pessoa ou os EUA inteiros
  function fitStart() {
    const r = el.map.getBoundingClientRect();
    const top = isDesktop() ? 60 : Math.max(0, el.chips.getBoundingClientRect().bottom - r.top);
    const pad = { paddingTopLeft: [16, top + 8], paddingBottomRight: [16, 12] };
    const demo = Store.list();
    if (DEMO && demo.length) map.fitBounds(L.latLngBounds(demo.map(p => [p.lat, p.lng])), pad);
    else map.setView(US_VIEW.center, US_VIEW.zoom);
  }
  // Posições que dependem da altura real da barra (o texto pode quebrar linha)
  function layout() {
    const bar = el.topbar.getBoundingClientRect();
    if (isDesktop()) {
      el.sheet.style.top = Math.round(bar.height) + 'px';
      el.chips.style.top = '';
    } else {
      el.sheet.style.top = '';
      el.chips.style.top = Math.round(bar.bottom + 8) + 'px';
    }
  }

  // ---------------------------------------------------------------------------
  // 9. Folha (celular): recolhida, meio e aberta
  // ---------------------------------------------------------------------------
  function setSheet(s) {
    el.sheet.dataset.state = s;
    el.handle.setAttribute('aria-expanded', String(s === 'open'));
    if (s !== 'open') el.body.scrollTop = 0;
    setTimeout(positionCrosshair, 300);
  }
  el.handle.addEventListener('click', () => {
    if (state.view === 'add1') return;
    setSheet(el.sheet.dataset.state === 'open' ? 'peek' : 'open');
  });
  // Arrastar para cima/baixo na alça
  let dragY = null;
  el.handle.addEventListener('pointerdown', e => { dragY = e.clientY; });
  window.addEventListener('pointerup', e => {
    if (dragY === null) return;
    const dy = e.clientY - dragY; dragY = null;
    if (state.view === 'add1') return;
    if (dy < -30) setSheet('open');
    else if (dy > 30) setSheet('peek');
  });

  // ---------------------------------------------------------------------------
  // 10. Telas da folha
  // ---------------------------------------------------------------------------
  // "Sunday, October 31. Sunset is at 6:42 PM." (o pôr do sol depende de onde é a área)
  function whenText() {
    const day = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(SEASON.night);
    const c = areaCenter(), ss = c && sunsetAt(c.lat, c.lng, SEASON.night);
    return ss ? t('homeWhen', { day, sunset: new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(ss) }) : t('homeWhenNoSun', { day });
  }
  const fmtWhen = d => new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);
  function catTag(id) {
    const c = CAT[id];
    return `<span class="tag" style="--c:${c.color}">${svg(ICONS[id])}${esc(t('cat_' + id))}</span>`;
  }
  // Ordena a lista: mais curtidas (padrão) ou mais perto (precisa da localização).
  // Casas com a luz apagada vão sempre para o fim.
  function sortPins(pins) {
    const by = Prefs.data.sort === 'near' && state.me ? 'near' : 'likes';
    const off = (a, b) => Number(isOff(a)) - Number(isOff(b));
    if (by === 'near') pins.sort((a, b) => off(a, b) || meters(state.me, a) - meters(state.me, b));
    else pins.sort((a, b) => off(a, b) || (b.likes || 0) - (a.likes || 0) || String(a.id).localeCompare(String(b.id)));
    return by;
  }
  function lightButton(p) {
    return `<div class="light-box">
      <button type="button" class="btn${p.lightOff ? ' btn-primary' : ''}" data-action="light" data-id="${esc(p.id)}" aria-pressed="${!!p.lightOff}">${p.lightOff ? t('lightOn') : t('lightOff')}</button>
      <p class="hint">${p.lightOff ? t('lightOnHint') : t('lightHint')}</p>
    </div>`;
  }
  function miniStats(p) {
    return `<div class="mini-stats"><span>${svg(ICONS.up)}${p.likes || 0}</span><span>${svg(ICONS.down)}${p.dislikes || 0}</span></div>`;
  }
  // Números que só o dono vê: quantos gostaram, quantos não gostaram e a proporção
  function statsBlock(p) {
    const up = p.likes || 0, down = p.dislikes || 0, total = up + down;
    if (!total) return `<div class="stats"><p class="meta">${t('statNone')}</p></div>`;
    const pct = Math.round((up * 100) / total);
    return `<div class="stats">
      <div class="stat"><span class="num">${up}</span><span class="lbl">${t('statLikes')}</span></div>
      <div class="stat"><span class="num">${down}</span><span class="lbl">${t('statDislikes')}</span></div>
      <div class="bar" role="img" aria-label="${t('statShare', { p: pct })}"><span style="width:${pct}%"></span></div>
      <p class="meta">${t('statShare', { p: pct })}</p>
    </div>`;
  }

  const views = {
    home() {
      const pins = visiblePins();
      const all = Store.list();
      const by = sortPins(pins);
      if (state.me) state.lastListAt = { ...state.me };
      const count = pins.length === 1 ? t('housesCount1') : t('housesCountN', { n: pins.length });
      const acct = Auth.current();
      let h = '<div class="stack">';
      if (DEMO) h += `<p class="note demo-note">${t('demoBanner')}</p>`;

      if (!Prefs.data.intro) {
        h += `<div class="card">
          <h3>${t('introTitle')}</h3>
          <p>${t('introText')}</p>
          ${isTouch() ? `<p class="small" style="margin-top:8px">${t('introGeo')}</p>` : ''}
          <div class="actions">
            ${isTouch()
              ? `<button type="button" class="btn btn-primary" data-action="intro-geo">${svg(ICONS.locate)}${t('introUseLoc')}</button>
                 <button type="button" class="btn" data-action="intro-close">${t('introNotNow')}</button>`
              : `<button type="button" class="btn btn-primary" data-action="intro-close">${t('introGotIt')}</button>`}
          </div>
          <p class="small" style="margin-top:12px">${t('introCookie')}</p>
        </div>`;
      }

      h += `<div class="head">
          <h2>${t('homeTitle')}</h2>
          <p class="when">${whenText()}</p>
        </div>
        <p class="note season">${isOpen() ? t('seasonOpen', { close: fmtWhen(new Date(SEASON.close - 60000)) }) : t('seasonBefore', { open: fmtWhen(SEASON.open), close: fmtWhen(new Date(SEASON.close - 60000)) })}</p>
        <div class="actions">
          <button type="button" class="btn btn-primary" data-action="add"${isOpen() ? '' : ' disabled'}>${svg(ICONS.plus)}${t('addPin')}</button>
          <button type="button" class="btn" data-action="${acct && hasHouse(acct) ? 'mine' : 'register-house'}"${isOpen() || (acct && hasHouse(acct)) ? '' : ' disabled'}>${acct && hasHouse(acct) ? t('myHouse') : t('registerHouse')}</button>
        </div>
        <div class="field area">
          <span class="label">${t('areaTitle')}</span>
          <div class="seg-wide" role="group" aria-label="${t('areaTitle')}">
            ${RADII.map(k => `<button type="button" class="seg-btn" data-action="radius" data-km="${k}" aria-pressed="${areaKm() === k}">${k} km</button>`).join('')}
          </div>
          <span class="hint">${state.me ? t('areaHintMe', { mi: (areaKm() * 0.621).toFixed(1) }) : t('areaHintMap', { mi: (areaKm() * 0.621).toFixed(1) })}</span>
        </div>
        <p class="tip">${t('homeTip')}</p>`;
      if (state.noTiles) h += `<p class="note note-tiles">${t('noTiles')}</p>`;

      // Ranking: as 5 mais bem avaliadas, com a distância até cada uma
      const top = top5();
      h += `<div class="card top5"><h3>${t('top5Title')}</h3>`;
      if (top.length) {
        h += '<ol class="top-list">' + top.map((p, i) => `<li><button type="button" class="row" data-action="open-pin" data-id="${esc(p.id)}">
            <span class="rank">${i + 1}</span>${miniIcon(p)}
            <span class="txt"><span class="title">${esc(pinTitle(p))}</span><span class="sub">${t('likesN', { n: p.likes || 0 })}</span></span>
            <span class="right">${state.me ? `<span class="dist">${fmtDist(meters(state.me, p))}</span>` : ''}</span>
          </button></li>`).join('') + '</ol>';
        if (!state.me) h += `<button type="button" class="link-btn" data-action="near">${t('top5Locate')}</button>`;
      } else h += `<p class="meta">${t('top5Empty')}</p>`;
      h += '</div>';

      // Resumo da conta (só para quem tem conta)
      if (acct) {
        const mp = myPin(acct);
        h += `<div class="card">
          <h3>${t('myAccount')}</h3>
          <p class="meta">${pinsText(acct)}</p>
          ${mp ? `<p><strong>${esc(pinTitle(mp))}</strong></p>${miniStats(mp)}` : ''}
          <div class="actions"><button type="button" class="btn" data-action="mine">${svg(ICONS.user)}${t('openAccount')}</button></div>
        </div>`;
      }

      h += `<div class="section" id="houses"><h3>${t('housesTitle')} <span class="count">${count}</span></h3>
        <div class="legend">
          <span class="lg">${miniIcon({ kind: 'owner' })}${t('legendOwner')}</span>
          <span class="lg">${miniIcon({ kind: 'community' })}${t('legendPin')}</span>
          <span class="lg"><span class="mini-fire">${FIRE_SVG}</span>${t('legendFire', { n: FIRE_AT })}</span>
          <span class="lg">${miniIcon({ kind: 'owner', lightOff: true })}${t('legendOff')}</span>
        </div>
        <div class="seg" role="group" aria-label="${t('sortLabel')}">
          <button type="button" data-action="sort" data-sort="likes" aria-pressed="${by === 'likes'}">${t('sortLikes')}</button>
          <button type="button" data-action="sort" data-sort="near" aria-pressed="${by === 'near'}">${t('sortNear')}</button>
        </div>`;
      if (pins.length) {
        h += '<ul class="list">' + pins.map(p => {
          const dist = state.me ? `<span>${fmtDist(meters(state.me, p))}</span>` : '';
          const fire = onFire(p) ? `<span class="mini-fire">${FIRE_SVG}</span>` : '';
          const likes = `<span class="likes">${fire}${svg(ICONS.up)}${p.likes || 0}</span>`;
          const sub = isOff(p) ? t('legendOff') : p.cats.map(c => t('cat_' + c)).join(', ');
          return `<li><button type="button" class="row" data-action="open-pin" data-id="${esc(p.id)}">
            ${miniIcon(p)}
            <span class="txt"><span class="title">${esc(pinTitle(p))}</span><span class="sub">${esc(sub)}</span></span>
            <span class="right">${likes}${dist}</span>
          </button></li>`;
        }).join('') + '</ul>';
      } else if (all.length) {
        h += `<p class="empty">${t('housesFiltered')}</p><button type="button" class="link-btn" data-action="clear-filters">${t('clearFilters')}</button>`;
      } else {
        h += `<p class="empty">${t('housesEmpty')}</p>`;
      }
      h += '</div>';

      h += `<div class="links">
          ${acct ? `<button type="button" class="link-btn" data-action="mine">${t('myAccount')}</button>` : ''}
          <button type="button" class="link-btn" data-action="about">${t('about')}</button>
        </div></div>`;
      return h;
    },

    pin(id) {
      const p = Store.list().find(x => x.id === id);
      if (!p) return views.home();
      const dist = state.me ? `<p class="meta">${t('away', { dist: fmtDist(meters(state.me, p)) })}</p>` : '';
      const armed = state.armedRemove === p.id;
      const owner = isOwnerPin(p);
      const mine = isMine(p) || p.mine;
      const mySuggestion = isMySuggestion(p);
      const rank = top5().findIndex(x => x.id === p.id);
      // Sem rótulos de tipo de moradia: abóbora e alfinete já dizem tudo
      const badges = [rank >= 0 ? t('rankBadge', { n: rank + 1 }) : '', p.demo ? t('example') : '', mine ? t('yours') : '',
        mySuggestion ? t('yourSuggestion') : ''].filter(Boolean);
      const myVote = Votes.of(p.id);
      const likesTxt = (p.likes || 0) === 1 ? t('likes1') : t('likesN', { n: p.likes || 0 });
      const fireLine = onFire(p) ? `<p class="fire-line"><span class="mini-fire">${FIRE_SVG}</span>${t('onFire', { n: FIRE_AT })}</p>` : '';
      const offLine = isOff(p) ? `<p class="off-line">${miniIcon(p)}${t('lightOffLine')}</p>` : '';
      // Só o dono apaga ou acende a luz da própria abóbora
      const light = mine && owner ? lightButton(p) : '';
      // Alfinete de visitante: o dono se cadastra e o alfinete vira a abóbora dele
      const claim = owner || mySuggestion || hasHouse(Auth.current()) ? ''
        : `<button type="button" class="link-btn" data-action="claim-signin" data-id="${esc(p.id)}">${t('claimSignIn')}</button>`;
      // Dono vê os números (inclusive "não gostei"); visitante vê só as curtidas e vota
      const votes = mine
        ? `<div><p class="label-strong">${t('yourVotes')}</p>${statsBlock(p)}</div>`
        : mySuggestion ? '' : `<div class="vote-box">
            <p class="meta">${likesTxt}</p>
            <div class="actions">
              <button type="button" class="btn vote up" data-action="vote" data-v="up" data-id="${esc(p.id)}" aria-pressed="${myVote === 'up'}">${svg(ICONS.up)}${t('like')}</button>
              <button type="button" class="btn vote down" data-action="vote" data-v="down" data-id="${esc(p.id)}" aria-pressed="${myVote === 'down'}">${svg(ICONS.down)}${t('dislike')}</button>
            </div>
            <p class="hint">${t('voteHint')}</p>
          </div>`;
      return `<div class="stack">
        <div class="head-row">
          <button type="button" class="icon-btn" data-action="home" aria-label="${t('back')}">${svg(ICONS.back)}</button>
          ${miniIcon(p)}
          <h2 class="title-lg">${esc(pinTitle(p))}</h2>
        </div>
        ${badges.length ? `<div class="tags">${badges.map(b => `<span class="badge">${b}</span>`).join('')}</div>` : ''}
        ${fireLine}${offLine}
        <div class="tags">${p.cats.map(catTag).join('')}</div>
        ${owner ? `<p class="meta">${t('hours', { from: fmtTime(p.from), to: fmtTime(p.to) })}</p>` : `<p class="meta">${t('suggestedNote')}</p>`}
        ${dist}
        ${isOff(p) || mine ? '' : `<button type="button" class="btn btn-primary" data-action="route" data-id="${esc(p.id)}">${svg(ICONS.compass)}${t('showWay')}</button>
          <a class="link-btn" href="${directionsUrl(p)}" target="_blank" rel="noopener">${t('openGoogle')}</a>`}
        ${light}
        ${votes}
        ${claim}
        ${mine || mySuggestion
          ? `<button type="button" class="btn btn-danger" data-action="remove" data-id="${esc(p.id)}">${armed ? t('removeConfirm') : (mine ? t('removeMine') : t('removeSuggestion'))}</button>`
          : owner ? `<div class="report-box"><button type="button" class="btn btn-quiet" data-action="report-owner" disabled aria-disabled="true">${t('reportReg')}</button>
              <p class="hint">${t('reportSoon')}</p></div>` : ''}
      </div>`;
    },

    // Contas. mode: 'join' = cadastro simples (só e-mail, para colocar pins);
    //              'register' = cadastro do dono (nome, e-mail, endereço, tipo de moradia);
    //              'signin' = entrar com o e-mail.
    account(arg) {
      const mode = (arg && arg.mode) || 'register';
      const cur = Auth.current();
      const f = state.acctForm || (state.acctForm = { name: '', email: (cur && cur.email) || '', address: '', homeType: 'house', unit: '' });
      const err = state.acctErr || {};
      const field = (id, name, label, errKey, attrs, hint) => `<div class="field${err[name] ? ' invalid' : ''}">
          <label for="${id}">${label}</label>
          <input class="input" id="${id}" name="${name}" ${attrs} value="${esc(f[name])}">
          ${hint ? `<span class="hint">${hint}</span>` : ''}
          <p class="err">${t(errKey)}</p>
        </div>`;
      const email = field('a-email', 'email', t('fEmail'), 'fEmailErr', 'type="email" inputmode="email" autocomplete="email"');
      const multi = f.homeType !== 'house';
      const owner = mode === 'register' ? field('a-name', 'name', t('fOwnerName'), 'fOwnerNameErr', 'maxlength="60" autocomplete="name"')
        + email
        + field('a-address', 'address', t('fAddress'), 'fAddressErr', `maxlength="80" autocomplete="street-address" placeholder="${esc(t('fAddressPh'))}"`)
        + `<fieldset class="field"><legend>${t('fHomeType')}</legend><div class="seg-wide" role="group">
            ${['house', 'townhouse', 'apartment'].map(v => `<label class="seg-opt"><input type="radio" name="homeType" value="${v}" ${f.homeType === v ? 'checked' : ''}>
              <span>${t('type_' + v)}</span></label>`).join('')}</div></fieldset>`
        + (multi ? field('a-unit', 'unit', t('fUnit'), 'fUnitErr', 'maxlength="6" autocomplete="off"', t('fUnitHint')) : '')
        + `<p class="hint">${t('fPrivateNote')}</p>` : '';
      const title = { join: t('joinTitle'), register: t('acctTitle'), signin: t('signInTitle') }[mode];
      const text = { join: t('joinText', { base: PIN_BASE, bonus: PIN_BONUS, max: PIN_BASE + PIN_BONUS }), register: t('acctText', { base: PIN_BASE }), signin: t('signInText') }[mode];
      return `<form class="form" id="acct-form" novalidate data-mode="${mode}">
        <div class="head-row">
          <button type="button" class="icon-btn" data-action="home" aria-label="${t('back')}">${svg(ICONS.back)}</button>
          <h2 class="title-lg">${title}</h2>
        </div>
        <p>${text}</p>
        ${mode === 'register' ? owner : email}
        <p class="meta">${t('acctLinkNote')}</p>
        <p class="note">${t('acctProto')}</p>
        <button type="submit" class="btn btn-primary">${t('acctContinue')}</button>
        ${mode === 'signin' ? `<button type="button" class="link-btn" data-action="acct-mode" data-mode="join">${t('acctNew')}</button>`
          : `<button type="button" class="link-btn" data-action="acct-mode" data-mode="signin">${t('acctHave')}</button>`}
      </form>`;
    },

    // Depois do cadastro: o dono decide se a casa entra no mapa do Halloween
    halloween() {
      const a = Auth.current();
      if (!hasHouse(a)) return views.account();
      const sug = nearSuggestion(a.house);
      return `<div class="stack">
        <div class="head"><h2>${t('hwTitle')}</h2><p class="when">${t('fYourHouse', { addr: esc(a.house.address) })}</p></div>
        ${sug ? `<p class="note">${t('hwSuggested', { n: sug.likes || 0 })}</p>` : ''}
        <button type="button" class="choice-card" data-action="hw-yes">
          ${miniIcon({ kind: 'owner' })}<span><strong>${t('hwYes')}</strong><span>${t('hwYesText')}</span></span>
        </button>
        <button type="button" class="choice-card" data-action="hw-no">
          <span class="mini-pk">${svg(ICONS.hide, 'ico-hide')}</span><span><strong>${t('hwNo')}</strong><span>${t('hwNoText')}</span></span>
        </button>
      </div>`;
    },

    // Painel do dono: a casa dele, se está no Halloween e os votos que recebeu
    mine() {
      const a = Auth.current();
      if (!a) return views.account();
      const p = myPin(a);
      const armed = p && state.armedRemove === p.id;
      let house;
      if (!hasHouse(a)) {
        house = `<p>${t('houseMissing')}</p>
          <div class="actions"><button type="button" class="btn btn-primary" data-action="reg-house">${t('setHouse')}</button></div>`;
      } else if (p) {
        house = `<div class="tags" style="margin-top:8px"><span class="badge">${t('houseIn')}</span></div>
          <p><strong>${esc(pinTitle(p))}</strong></p>
          ${statsBlock(p)}
          <div class="actions"><button type="button" class="btn" data-action="open-pin" data-id="${esc(p.id)}">${t('viewOnMap')}</button></div>
          ${lightButton(p)}
          <button type="button" class="btn btn-danger" data-action="remove" data-id="${esc(p.id)}">${armed ? t('removeConfirm') : t('hwLeave')}</button>`;
      } else {
        house = `<div class="tags" style="margin-top:8px"><span class="badge">${t('houseOut')}</span></div>
          <p>${t('hwNoText')}</p>
          <div class="actions"><button type="button" class="btn btn-primary" data-action="hw-yes">${t('hwSignUp')}</button></div>`;
      }
      const mp2 = myPins(a), top = top5().map(x => x.id), bonus = hasTopBonus(a);
      const pinsCard = `<div class="card">
          <h3>${t('myPins')}</h3>
          <p class="meta">${pinsText(a)}</p>
          <p class="hint">${bonus ? t('bonusOn', { bonus: PIN_BONUS }) : t('bonusOff', { bonus: PIN_BONUS, max: PIN_BASE + PIN_BONUS })}</p>
          ${mp2.length ? '<ul class="list">' + mp2.map(p => {
            const r = top.indexOf(p.id);
            return `<li><button type="button" class="row" data-action="open-pin" data-id="${esc(p.id)}">${miniIcon(p)}
              <span class="txt"><span class="title">${esc(pinTitle(p))}</span><span class="sub">${t('likesN', { n: p.likes || 0 })}${r >= 0 ? ' ' + t('rankBadge', { n: r + 1 }) : ''}</span></span></button></li>`;
          }).join('') + '</ul>' : ''}
          ${pinsLeft(a) ? `<div class="actions"><button type="button" class="btn btn-primary" data-action="add">${svg(ICONS.plus)}${t('addPin')}</button></div>` : ''}
        </div>`;
      return `<div class="stack">
        <div class="head-row">
          <button type="button" class="icon-btn" data-action="home" aria-label="${t('back')}">${svg(ICONS.back)}</button>
          <h2 class="title-lg">${t('myAccount')}</h2>
        </div>
        ${a.name ? `<p><strong>${esc(a.name)}</strong></p>` : ''}
        <p class="meta">${t('signedInAs', { email: esc(a.email) })}</p>
        ${a.type === 'owner' || hasHouse(a) ? `<div class="card">
          <h3>${t('myHouse')}</h3>
          ${hasHouse(a) ? `<p class="meta">${esc(a.house.address)}${a.house.unit ? ' ' + esc(t('unitN', { u: a.house.unit })) : ''}</p>` : ''}
          ${house}
        </div>` : `<div class="card"><h3>${t('myHouse')}</h3><p class="meta">${t('ownHouseInvite')}</p>
          <div class="actions"><button type="button" class="btn" data-action="register-house">${t('registerHouse')}</button></div></div>`}
        ${pinsCard}
        <p class="meta">${t('mineNoComments')}</p>
        <button type="button" class="btn" data-action="sign-out">${t('signOut')}</button>
        <button type="button" class="btn btn-danger" data-action="delete-account">${state.armedDelete ? t('deleteConfirm') : t('deleteAccount')}</button>
        <p class="hint">${t('deleteHint')}</p>
      </div>`;
    },

    // Caminho até a casa: bússola + próxima curva + distância. A rota aparece no mapa.
    route(id) {
      const p = Store.list().find(x => x.id === id);
      if (!p) return views.home();
      const head = `<div class="head-row">
          <button type="button" class="icon-btn" data-action="route-stop" data-id="${esc(p.id)}" aria-label="${t('back')}">${svg(ICONS.back)}</button>
          ${miniIcon(p)}<h2 class="title-lg">${esc(pinTitle(p))}</h2>
        </div>`;
      if (state.routeLoading) return `<div class="stack">${head}<p class="meta">${t('routeFetching')}</p></div>`;
      if (!state.me) return `<div class="stack">${head}<p>${t('routeNeedsLoc')}</p>
        <div class="actions"><button type="button" class="btn btn-primary" data-action="route" data-id="${esc(p.id)}">${svg(ICONS.locate)}${t('introUseLoc')}</button></div></div>`;
      const R = state.route && state.route.id === id ? state.route.r : null;
      if (!R || R.error) return `<div class="stack">${head}<p class="meta">${t({ far: 'routeFar', offline: 'routeOffline' }[R && R.error] || 'routeNone')}</p>
        <div class="actions"><button type="button" class="btn" data-action="route-stop" data-id="${esc(p.id)}">${t('back')}</button>
        <a class="link-btn" href="${directionsUrl(p)}" target="_blank" rel="noopener">${t('openGoogle')}</a></div></div>`;
      const compassBtn = Compass.heading == null
        ? `<p class="hint" id="compass-hint">${Compass.available ? t('compassOffHint') : t('compassNone')}</p>
           ${Compass.available ? `<button type="button" class="btn" data-action="compass-on">${svg(ICONS.compass)}${t('compassOn')}</button>` : ''}` : '';
      return `<div class="stack route">
        ${head}
        <div class="compass-row">
          <svg class="compass" viewBox="0 0 200 200" role="img" aria-labelledby="route-head">
            <g id="rose">
              <circle cx="100" cy="100" r="92" class="c-ring"/>
              ${Array.from({ length: 36 }, (_, k) => `<line x1="100" y1="${k % 9 === 0 ? 12 : 14}" x2="100" y2="${k % 9 === 0 ? 26 : 20}" class="c-tick" transform="rotate(${k * 10} 100 100)"/>`).join('')}
              <text x="100" y="44" class="c-n">N</text><text x="160" y="106" class="c-l">E</text>
              <text x="100" y="168" class="c-l">S</text><text x="40" y="106" class="c-l">W</text>
            </g>
            <g id="arrow"><path d="M100 46 124 120 100 108 76 120Z" class="c-arrow"/></g>
            <circle cx="100" cy="100" r="5" class="c-hub"/>
          </svg>
          <div class="route-txt">
            <p class="route-head" id="route-head"></p>
            <p class="route-next" id="route-next"></p>
            <p class="meta" id="route-left"></p>
          </div>
        </div>
        ${compassBtn}
        <p class="hint">${t('routeHint')}</p>
        <div class="actions">
          <button type="button" class="btn" data-action="route-stop" data-id="${esc(p.id)}">${t('routeStop')}</button>
          <a class="link-btn" href="${directionsUrl(p)}" target="_blank" rel="noopener">${t('openGoogle')}</a>
        </div>
      </div>`;
    },

    add1() {
      const home = state.draft && state.draft.kind === 'home';    // cadastro do dono
      return `<div class="stack">
        <div class="head-row">
          <button type="button" class="icon-btn" data-action="cancel-add" aria-label="${t('cancel')}">${svg(ICONS.back)}</button>
          <div class="head"><h2>${home ? t('add1Title') : t('suggestMapTitle')}</h2><p class="when">${home ? t('add1Text') : t('suggestMapText')}</p></div>
        </div>
        <div class="actions">
          <button type="button" class="btn" data-action="add-loc">${svg(ICONS.locate)}${t('add1UseLoc')}</button>
          <button type="button" class="btn btn-primary" data-action="add-confirm">${t('add1Confirm')}</button>
        </div>
      </div>`;
    },

    add2() {
      const f = state.draft.form;
      const err = state.draft.errors || {};
      // Sugestão de visitante: só categorias, sem nenhum texto livre (evita ofensas)
      if (state.draft.kind === 'community') {
        return `<form class="form" id="add-form" novalidate>
          <div class="head-row">
            <button type="button" class="icon-btn" data-action="add-back" aria-label="${t('back')}">${svg(ICONS.back)}</button>
            <h2 class="title-lg">${t('suggestTitle')}</h2>
          </div>
          <p class="placed"><span>${t('fPlaced')}</span><button type="button" class="link-btn" data-action="add-back">${t('fMove')}</button></p>
          <p>${t('suggestText')}</p>
          <fieldset class="field${err.cats ? ' invalid' : ''}" style="border:0;padding:0;margin:0">
            <legend class="label" style="font-weight:700;margin-bottom:6px">${t('fSaw')}</legend>
            <div class="choices">${CATS.map(c => `<label class="choice" style="--c:${c.color}">
              <input type="checkbox" name="cats" value="${c.id}"${f.cats.includes(c.id) ? ' checked' : ''}>
              <span>${svg(ICONS[c.id])}${t('cat_' + c.id)}</span></label>`).join('')}</div>
            <p class="err">${t('fCatsErr')}</p>
          </fieldset>
          <button type="submit" class="btn btn-primary">${svg(ICONS.plus)}${t('suggestTitle')}</button>
        </form>`;
      }
      const acct = Auth.current();
      return `<form class="form" id="add-form" novalidate>
        <div class="head-row">
          <button type="button" class="icon-btn" data-action="hw-back" aria-label="${t('back')}">${svg(ICONS.back)}</button>
          <h2 class="title-lg">${t('add2Title')}</h2>
        </div>
        <p class="placed"><span>${t('fYourHouse', { addr: esc(hasHouse(acct) ? acct.house.address : '') })}</span></p>

        <p class="meta">${t('fNoName')}</p>

        <fieldset class="field${err.cats ? ' invalid' : ''}" style="border:0;padding:0;margin:0">
          <legend class="label" style="font-weight:700;margin-bottom:6px">${t('fCats')}</legend>
          <div class="choices">${CATS.map(c => `<label class="choice" style="--c:${c.color}">
            <input type="checkbox" name="cats" value="${c.id}"${f.cats.includes(c.id) ? ' checked' : ''}>
            <span>${svg(ICONS[c.id])}${t('cat_' + c.id)}</span></label>`).join('')}</div>
          <p class="err">${t('fCatsErr')}</p>
        </fieldset>


        <div class="field">
          <span class="label">${t('fHours')}</span>
          <div class="two">
            <label for="f-from">${t('fFrom')}<input class="input" type="time" id="f-from" name="from" value="${esc(f.from)}"></label>
            <label for="f-to">${t('fTo')}<input class="input" type="time" id="f-to" name="to" value="${esc(f.to)}"></label>
          </div>
        </div>

        <div class="field${err.consent ? ' invalid' : ''}">
          <label class="check" for="f-consent"><input type="checkbox" id="f-consent" name="consent"${f.consent ? ' checked' : ''}>${t('fConsent')}</label>
          <p class="err">${t('fConsentErr')}</p>
        </div>

        <button type="submit" class="btn btn-primary">${svg(ICONS.plus)}${t('submit')}</button>
      </form>`;
    },

    added(id) {
      const p = Store.list().find(x => x.id === id);
      const owner = p ? isOwnerPin(p) : true;
      return `<div class="stack">
        <div class="head"><h2>${owner ? t('addedTitle') : t('addedTitleSuggest')}</h2>
          <p class="when">${owner ? t('addedText') : t('addedTextSuggest')}</p></div>
        <p class="note">${owner ? t('addedProto') : t('addedProtoSuggest')}</p>
        <div class="actions">
          <button type="button" class="btn" data-action="open-pin" data-id="${esc(id)}">${owner ? t('yours') : t('yourSuggestion')}</button>
          <button type="button" class="btn btn-primary" data-action="home">${t('done')}</button>
        </div>
      </div>`;
    },

    about() {
      return `<div class="stack">
        <div class="head-row">
          <button type="button" class="icon-btn" data-action="home" aria-label="${t('back')}">${svg(ICONS.back)}</button>
          <h2 class="title-lg">${t('aboutTitle')}</h2>
        </div>
        <p>${t('aboutWhat')}</p>
        <p>${t('aboutPrivacy', { n4: PIN_BASE, n8: PIN_BASE + PIN_BONUS })}</p>
        <div class="legend">
          <span class="lg">${miniIcon({ kind: 'owner' })}${t('legendOwner')}</span>
          <span class="lg">${miniIcon({ kind: 'community' })}${t('legendPin')}</span>
          <span class="lg"><span class="mini-fire">${FIRE_SVG}</span>${t('legendFire', { n: FIRE_AT })}</span>
          <span class="lg">${miniIcon({ kind: 'owner', lightOff: true })}${t('legendOff')}</span>
        </div>
        <p>${t('aboutPumpkins', { n: FIRE_AT })}</p>
        <p>${t('aboutVotes')}</p>
        <div class="tags">${catTag('teal')}</div>
        <p>${t('aboutTeal')}</p>
        <p class="meta">${t('aboutCookie')}</p>
        <p class="note">${t('aboutProto')}</p>
        ${state.noTiles ? `<p class="note">${t('noTiles')}</p>` : ''}
        <p class="meta">${t('aboutSources')}</p>
      </div>`;
    }
  };

  function directionsUrl(p) {
    return `https://www.google.com/maps/dir/?api=1&destination=${p.lat.toFixed(6)},${p.lng.toFixed(6)}&travelmode=walking`;
  }

  function render() {
    const fn = views[state.view] || views.home;
    el.body.innerHTML = fn(state.arg);
    if (state.view === 'add2') bindForm();
    if (el.body.querySelector('#acct-form')) bindAccount();
    if (state.view === 'route') updateCompass();
  }

  // Formulário da conta (modos: join, register, signin).
  function bindAccount() {
    const form = $('#acct-form'), f = state.acctForm, mode = form.dataset.mode;
    form.addEventListener('input', e => { if (e.target.name in f && e.target.type !== 'radio' && e.target.type !== 'checkbox') f[e.target.name] = e.target.value; });
    form.addEventListener('change', e => {
      if (e.target.name === 'homeType') { f.homeType = e.target.value; render(); }     // mostra/esconde a unidade
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const email = f.email.trim().toLowerCase();
      const multi = f.homeType !== 'house';
      const err = {
        email: !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email),
        name: mode === 'register' && f.name.trim().length < 2,
        address: mode === 'register' && f.address.trim().length < 4,
        unit: mode === 'register' && multi && f.unit.trim() !== '' && !/^[A-Za-z0-9-]{1,6}$/.test(f.unit.trim())
      };
      if (err.name || err.email || err.address || err.unit) {
        state.acctErr = err; render();
        const bad = el.body.querySelector('.invalid input'); if (bad) bad.focus();
        return;
      }
      state.acctErr = null;
      const next = state.arg && state.arg.next;
      if (mode === 'signin') {
        if (!Auth.signIn(email)) { toast(t('signInNotFound')); return; }
        state.acctForm = null; toast(t('signedIn'));
        if (next === 'pin') startAdd(); else go('mine', null, isDesktop() ? null : 'open');
        return;
      }
      if (mode === 'join') {                            // cadastro simples: já pode colocar pins
        Auth.join(email); state.acctForm = null;
        toast(t('joined', { n: PIN_BASE }));
        if (next === 'pin') startAdd(); else go('mine', null, isDesktop() ? null : 'open');
        return;
      }
      // Dono: guarda os dados e segue para marcar a casa no mapa; a conta é criada no fim
      state.reg = { name: f.name.trim().slice(0, 60), email, address: f.address.trim().slice(0, 80),
        homeType: f.homeType, unit: multi ? f.unit.trim().toUpperCase() : '' };
      state.acctForm = null;
      const claimed = state.arg && state.arg.claim && Store.list().find(p => p.id === state.arg.claim);
      beginAdd('home', claimed);
    });
  }
  function go(view, arg, sheetState) {
    if (view !== 'route' && state.route) stopRoute();
    state.view = view; state.arg = arg;
    state.armedRemove = null; state.armedDelete = false;
    document.body.classList.toggle('adding', view === 'add1');
    render();
    el.body.scrollTop = 0;
    if (sheetState) setSheet(sheetState);
  }

  // ---------------------------------------------------------------------------
  // 10b. Rota e bússola
  // ---------------------------------------------------------------------------
  // Bússola do celular. iPhone: webkitCompassHeading (pede permissão num toque).
  // Android: deviceorientationabsolute (alpha medido a partir do norte).
  const Compass = {
    heading: null, on: false,
    available: typeof window.DeviceOrientationEvent !== 'undefined' && isTouch(),
    onEvent(e) {
      let hd = null;
      if (typeof e.webkitCompassHeading === 'number') hd = e.webkitCompassHeading;
      else if (e.absolute && typeof e.alpha === 'number') hd = (360 - e.alpha) % 360;
      if (hd == null) return;
      const first = Compass.heading == null;
      Compass.heading = hd;
      if (first && state.view === 'route') render();
      scheduleCompass();
    },
    start() {
      if (this.on) return; this.on = true;
      window.addEventListener('deviceorientationabsolute', this.onEvent);
      window.addEventListener('deviceorientation', this.onEvent);
    },
    stop() {
      this.on = false; this.heading = null;
      window.removeEventListener('deviceorientationabsolute', this.onEvent);
      window.removeEventListener('deviceorientation', this.onEvent);
    },
    async enable() {
      const D0 = window.DeviceOrientationEvent;
      if (D0 && typeof D0.requestPermission === 'function') {
        try { if ((await D0.requestPermission()) !== 'granted') return false; } catch (e) { return false; }
      }
      this.start(); return true;
    }
  };
  const CARD = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  const cardinal = b => t('dir_' + CARD[Math.round(b / 45) % 8]);

  // Onde a pessoa está na rota, para onde apontar e qual a próxima curva
  function guidance() {
    const R = state.route.r, me = state.me;
    let bestI = 0, bestD = Infinity, along = 0;
    for (let i = 0; i < R.pts.length - 1; i++) {        // ponto mais perto da pessoa, segmento a segmento
      const a = R.pts[i], b = R.pts[i + 1], L2 = meters(a, b) || 1e-9;
      const tt = Math.max(0, Math.min(1, ((me.lat - a.lat) * (b.lat - a.lat) + (me.lng - a.lng) * (b.lng - a.lng) * Math.cos(me.lat * Math.PI / 180) ** 2)
        / ((b.lat - a.lat) ** 2 + ((b.lng - a.lng) * Math.cos(me.lat * Math.PI / 180)) ** 2 || 1e-12)));
      const q = { lat: a.lat + (b.lat - a.lat) * tt, lng: a.lng + (b.lng - a.lng) * tt };
      const d = meters(me, q);
      if (d < bestD) { bestD = d; bestI = i; along = R.cum[i] + L2 * tt; }
    }
    // Mira: o primeiro ponto da rota a pelo menos 15 m à frente
    let target = R.pts[R.pts.length - 1];
    for (let i = bestI + 1; i < R.pts.length; i++) if (R.cum[i] - along >= 15) { target = R.pts[i]; break; }
    const left = Math.max(0, R.total - along);
    const next = R.steps.find(st => st.at > along + 5);
    return { brg: bearing(me, target), off: bestD, left, next: next ? { ...next, in: next.at - along } : null, arrived: left < 15 };
  }

  let compassFrame = 0;
  function scheduleCompass() { if (!compassFrame) compassFrame = requestAnimationFrame(() => { compassFrame = 0; updateCompass(); }); }
  function updateCompass() {
    if (state.view !== 'route' || !state.route || state.route.r.error || !state.me) return;
    const g = guidance(), hd = Compass.heading || 0;      // sem bússola: o topo da tela é o norte (como o mapa)
    const rose = $('#rose'), arrow = $('#arrow');
    if (rose) rose.setAttribute('transform', `rotate(${-hd} 100 100)`);
    if (arrow) arrow.setAttribute('transform', `rotate(${g.brg - hd} 100 100)`);
    const H = $('#route-head'), N = $('#route-next'), Lf = $('#route-left');
    if (H) H.textContent = g.arrived ? t('routeArrived') : t('routeHead', { dir: cardinal(g.brg) });
    if (N) N.textContent = g.arrived ? '' : g.next
      ? t(g.next.name ? 'routeTurnOnto' : 'routeTurn', { dist: fmtDist(g.next.in), dir: t(g.next.sharp ? 'turnSharp_' + g.next.dir : 'turn_' + g.next.dir), street: g.next.name })
      : t('routeStraight', { dist: fmtDist(g.left) });
    if (Lf) Lf.textContent = g.arrived ? '' : t('routeLeft', { dist: fmtDist(g.left), min: Math.max(1, Math.round(g.left / 80)) });
  }
  function drawRoute() {
    routeLayer.clearLayers();
    if (!state.route || state.route.r.error) return;
    const ll = state.route.r.pts.map(q => [q.lat, q.lng]);
    L.polyline(ll, { color: '#171320', weight: 9, opacity: 0.9, interactive: false }).addTo(routeLayer);
    L.polyline(ll, { color: '#ffb547', weight: 5, opacity: 1, dashArray: '2 10', lineCap: 'round', interactive: false }).addTo(routeLayer);
  }
  function fitRoute() {
    if (!state.route || state.route.r.error) return;
    const v = visibleBox();
    map.fitBounds(L.latLngBounds(state.route.r.pts.map(q => [q.lat, q.lng])),
      { paddingTopLeft: [30, v.top + 36], paddingBottomRight: [30, (v.height - v.bottom) + 36], maxZoom: 18 });
  }
  async function startRoute(id) {
    const p = Store.list().find(x => x.id === id);
    if (!p) return;
    if (!state.me) await locate({ fly: false });
    state.route = null;
    if (state.me) {
      state.routeLoading = true;
      go('route', id, isDesktop() ? null : 'half');
      const r = await buildRoute(state.me, p);
      state.routeLoading = false;
      if (state.view !== 'route' || state.arg !== id) return;      // a pessoa saiu enquanto carregava
      state.route = { id, r };
      render();
    } else go('route', id, isDesktop() ? null : 'half');
    if (!state.route || state.route.r.error) return;
    drawRoute();
    setTimeout(() => { fitRoute(); updateCompass(); }, 340);
    if (Compass.available && !Compass.on && !(window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function')) Compass.start();
  }
  function stopRoute() { state.route = null; state.routeLoading = false; routeLayer.clearLayers(); Compass.stop(); }
  // A pessoa andou: se saiu mais de 40 m da rota, recalcula; senão só atualiza a bússola
  let rerouting = false;
  async function onRouteMove() {
    if (!state.route || state.route.r.error) return;
    const p = Store.list().find(x => x.id === state.route.id);
    if (p && !rerouting && guidance().off > 40) {
      rerouting = true;
      const r = await buildRoute(state.me, p);
      rerouting = false;
      if (state.route && !r.error) { state.route.r = r; drawRoute(); }
    }
    updateCompass();
  }

  function openDetail(type, id) {
    select(id);
    const p = Store.list().find(x => x.id === id);
    go(type, id, isDesktop() ? null : 'half');
    // espera a folha terminar de subir para centralizar na parte visível
    if (p) setTimeout(() => focusPoint([p.lat, p.lng], Math.max(map.getZoom(), 17)), 320);
  }

  // ---------------------------------------------------------------------------
  // 11. Fluxo "Adicionar minha casa"
  // ---------------------------------------------------------------------------
  // Sempre pergunta primeiro: "é minha casa" (só com cadastro) ou "estou sugerindo" (alfinete, sem conta).
  // Ver o mapa não precisa de conta. Colocar pin precisa do cadastro simples e de cota livre.
  function startAdd() {
    if (!isOpen()) { toast(t('seasonClosed', { open: fmtWhen(SEASON.open) })); return; }
    const a = Auth.current();
    if (!a) { state.acctForm = null; go('account', { mode: 'join', next: 'pin' }, isDesktop() ? null : 'open'); return; }
    if (!pinsLeft(a)) { toast(t('noPinsLeft', { max: pinAllowance(a) })); go('mine', null, isDesktop() ? null : 'open'); return; }
    beginAdd('community');
  }

  // Passo do mapa. kind: 'home' = dono marcando a casa no cadastro; 'community' = alfinete de visitante.
  function beginAdd(kind, at) {
    if (!state.draft || state.draft.kind !== kind) {
      state.draft = { kind, lat: null, lng: null, errors: {}, form: { title: '', cats: [], desc: '', from: '17:30', to: '21:00', consent: false } };
    }
    select(null);
    go('add1', null, isDesktop() ? null : 'mid');
    if (at) setTimeout(() => focusPoint([at.lat, at.lng], 19), 320);   // começa no alfinete assumido
    else if (map.getZoom() < 17) map.setZoom(17);
    setTimeout(positionCrosshair, 320);
  }

  function confirmSpot() {
    const ll = map.containerPointToLatLng(crossPoint());
    if (!inUS(ll.lat, ll.lng)) { toast(t('outsideUS')); return; }
    if (!inArea(ll)) { toast(t('outsideArea', { km: areaKm() })); return; }
    const d = state.draft;
    if (d.kind === 'home') {
      // Cadastro: a casa não pode ser de outro dono; um alfinete de visitante ali vira a abóbora dele depois
      const me = Auth.stored();
      const myId = me && state.reg && me.email !== state.reg.email ? null : me && me.id;
      const reg0 = state.reg || { address: (me && me.house && me.house.address) || '', homeType: 'house', unit: '' };
      const multi = reg0.homeType && reg0.homeType !== 'house';
      if (Houses.takenBy(reg0.address, ll, myId, multi, reg0.unit)
          || (!multi && Store.all().some(p => isOwnerPin(p) && !p.multi && meters(p, ll) < OWNER_MIN_M && !(myId && p.ownerId === myId)))) {
        toast(t('houseTaken')); return;
      }
      const reg = state.reg || (() => { const a = Auth.current() || {}; return { name: a.name || '', email: a.email || '', address: '' }; })();
      Auth.register({ ...reg, lat: ll.lat, lng: ll.lng });
      state.reg = null; state.draft = null;
      toast(t('registered'));
      go('halloween', null, isDesktop() ? null : 'open');
      return;
    }
    const acct = Auth.current();
    if (hasHouse(acct) && meters(acct.house, ll) < OWN_HOUSE_M) { toast(t('ownHouseNoPin')); return; }   // nunca na própria casa
    if (Store.list().some(p => meters(p, ll) < SAME_SPOT_M)) { toast(t('dupHere')); return; }
    if (!acct || !pinsLeft(acct)) { toast(t('noPinsLeft', { max: acct ? pinAllowance(acct) : PIN_BASE })); return; }
    d.lat = ll.lat; d.lng = ll.lng;
    go('add2', null, isDesktop() ? null : 'open');
  }

  // "Sim, quero minha casa no mapa": abre os detalhes da abóbora no ponto do cadastro.
  // Se um visitante já sugeriu a casa, as categorias dele vêm marcadas.
  function beginOwnerDetails() {
    const a = Auth.current();
    if (!hasHouse(a)) { go('account', { mode: 'register' }, isDesktop() ? null : 'open'); return; }
    const sug = a.house.homeType === 'house' || !a.house.homeType ? nearSuggestion(a.house) : null;
    state.draft = { kind: 'owner', lat: a.house.lat, lng: a.house.lng, errors: {},
      form: { title: '', cats: sug ? sug.cats.slice() : [], desc: '', from: '17:30', to: '21:00', consent: false } };
    go('add2', null, isDesktop() ? null : 'open');
  }
  function bindForm() {
    const form = $('#add-form');
    const f = state.draft.form;
    form.addEventListener('input', e => {
      const n = e.target.name;
      if (n === 'from') f.from = e.target.value;
      if (n === 'to') f.to = e.target.value;
    });
    form.addEventListener('change', e => {
      if (e.target.name === 'cats') {
        f.cats = [...form.querySelectorAll('input[name="cats"]:checked')].map(i => i.value);
        if (f.cats.length) { state.draft.errors.cats = false; e.target.closest('.field').classList.remove('invalid'); }
      }
      if (e.target.name === 'consent') {
        f.consent = e.target.checked;
        if (f.consent) { state.draft.errors.consent = false; e.target.closest('.field').classList.remove('invalid'); }
      }
    });
    form.addEventListener('submit', e => { e.preventDefault(); submitAdd(); });
  }
  // Tipo de moradia do dono que aparece na abóbora (a unidade só se ele escolheu mostrar)
  function ownerHomeFields() {
    const h = (Auth.current() || {}).house || {};
    return { homeType: h.homeType || 'house', multi: (h.homeType || 'house') !== 'house' };   // nada disso aparece no site
  }
  function submitAdd() {
    const d = state.draft, f = d.form;
    const owner = d.kind === 'owner';
    d.errors = { cats: f.cats.length === 0, consent: owner && !f.consent };
    if (d.errors.cats || d.errors.consent) {
      render();
      const bad = el.body.querySelector('.invalid');
      if (bad) bad.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    const base = {
      id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      lat: +d.lat.toFixed(6), lng: +d.lng.toFixed(6),
      cats: f.cats.slice(),
      status: 'approved',         // sem texto, a casa entra na hora e já pode receber votos
      likes: 0, dislikes: 0,
      created: new Date().toISOString()
    };
    let pin = owner
      ? { ...base, kind: 'owner',
          title: '', desc: '',                            // ninguém escreve texto: nem nome, nem descrição
          from: f.from || '17:30', to: f.to || '21:00',  // sem foto e sem revisão: entra na hora
          ownerId: Auth.current().id, ...ownerHomeFields() }
      : { ...base, kind: 'community',                // pin: sem texto, sem foto
          title: '', desc: '', from: '17:30', to: '21:00',
          createdBy: Auth.current().id };            // conta para a cota e permite remover o próprio pin
    // Confere de novo no envio: outra conta pode ter posto abóbora na mesma casa nesse meio-tempo
    if (owner && !pin.multi && Store.all().some(p => isOwnerPin(p) && !p.multi && p.ownerId !== pin.ownerId && meters(p, d) < OWNER_MIN_M)) {
      toast(t('houseTaken')); return;
    }
    if (!owner && !pinsLeft(Auth.current())) { toast(t('noPinsLeft', { max: pinAllowance(Auth.current()) })); return; }
    const sug = owner && !pin.multi ? nearSuggestion(d) : null;     // sobrado: não junta com alfinete vizinho
    if (sug) {
      // O alfinete que visitantes colocaram na casa vira a abóbora do dono e mantém as curtidas
      const { id, likes, dislikes, created, ...details } = pin;
      details.fromSuggestion = { status: sug.status, cats: sug.cats.slice() };   // para voltar a ser alfinete
      Store.update(sug.id, details);
      pin = Store.all().find(p => p.id === sug.id);
    } else {
      Store.add(pin);
    }
    if (owner) Auth.update(a => { a.house.halloween = true; });
    state.draft = null;
    state.selected = pin.id;
    renderPins(true);
    go('added', pin.id, isDesktop() ? null : 'half');
    setTimeout(() => focusPoint([pin.lat, pin.lng], 18), 320);
  }

  // ---------------------------------------------------------------------------
  // 12. Ações (um único ouvinte para a folha)
  // ---------------------------------------------------------------------------
  el.body.addEventListener('click', async e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const a = btn.dataset.action, id = btn.dataset.id;
    switch (a) {
      case 'home': select(null); go('home', null, isDesktop() ? null : 'peek'); break;
      case 'about': go('about', null, isDesktop() ? null : 'open'); break;
      case 'add': startAdd(); break;
      case 'register-house': {             // cadastro do dono (quem já é membro aproveita o e-mail)
        const cur = Auth.current();
        if (hasHouse(cur)) { go('mine', null, isDesktop() ? null : 'open'); break; }
        if (!isOpen()) { toast(t('seasonClosed', { open: fmtWhen(SEASON.open) })); break; }
        state.acctForm = null; state.acctErr = null;
        go('account', { mode: 'register' }, isDesktop() ? null : 'open');
        break;
      }
      case 'radius':
        Prefs.set('radius', Number(btn.dataset.km));      // fica guardado no cookie
        drawArea(); renderPins(); render();
        break;
      case 'route': startRoute(id); break;
      case 'route-stop': stopRoute(); openDetail('pin', id); break;
      case 'compass-on': {
        const ok = await Compass.enable();
        if (!ok) toast(t('compassDenied'));
        render();
        break;
      }
      case 'claim-signin': state.acctForm = null; go('account', { mode: 'register', claim: id }, isDesktop() ? null : 'open'); break;
      case 'acct-mode': state.acctErr = null; go('account', { ...(state.arg || {}), mode: btn.dataset.mode }); break;
      case 'reg-house': {                 // conta antiga, sem casa: refaz o cadastro com os dados que já tem
        const a = Auth.current() || {};
        state.acctForm = { name: a.name || '', email: a.email || '', address: '' };
        go('account', { mode: 'register' }, isDesktop() ? null : 'open');
        break;
      }
      case 'light': {
        const p = Store.all().find(x => x.id === id);
        if (!p || !isMine(p)) break;                  // só o dono da abóbora
        const off = !p.lightOff;
        Store.update(id, { lightOff: off });
        renderPins(); render();
        toast(off ? t('lightOffToast') : t('lightOnToast'));
        break;
      }
      case 'hw-yes': if (!isOpen()) { toast(t('seasonClosed', { open: fmtWhen(SEASON.open) })); break; } beginOwnerDetails(); break;
      case 'hw-back': state.draft = null; go(myPin(Auth.current()) ? 'mine' : 'halloween', null); break;
      case 'hw-no':
        Auth.update(acc => { acc.house.halloween = false; });   // só não vira abóbora; nada sai do mapa
        toast(t('hwOff'));
        go('mine', null, isDesktop() ? null : 'open');
        break;
      case 'near':
        if (!state.me) await locate({ fly: true });
        if (state.me) { go('home', null, isDesktop() ? null : 'open'); const s = $('#houses'); if (s) s.scrollIntoView({ block: 'start' }); }
        break;
      case 'intro-geo':
        Prefs.set('intro', true); render(); setSheet('peek');
        await locate({ fly: true });
        break;
      case 'intro-close':
        Prefs.set('intro', true);
        if (Prefs.data.geo === 'ask') Prefs.set('geo', 'no');
        render(); if (!isDesktop()) setSheet('peek');
        break;
      case 'open-pin': openDetail('pin', id); break;
      case 'clear-filters': Prefs.set('filters', []); renderChips(); renderPins(); render(); break;
      case 'cancel-add': state.draft = null; state.reg = null; go('home', null, isDesktop() ? null : 'peek'); break;
      case 'add-loc': {
        const me = await locate({ fly: false, zoom: 19 });
        if (me && inUS(me.lat, me.lng)) focusPoint([me.lat, me.lng], 19);
        break;
      }
      case 'add-confirm': confirmSpot(); break;
      case 'add-back':
        go('add1', null, isDesktop() ? null : 'mid');
        if (state.draft && state.draft.lat) setTimeout(() => focusPoint([state.draft.lat, state.draft.lng], 19), 320);
        break;
      case 'vote': {
        const p = Store.list().find(x => x.id === id);
        if (!p || isMine(p) || p.mine || isMySuggestion(p)) { toast(t('ownHouseNoVote')); break; }
        Store.vote(id, btn.dataset.v);
        renderPins();          // a abóbora cresce (ou pega fogo) na hora
        render();
        break;
      }
      case 'sort':
        Prefs.set('sort', btn.dataset.sort);       // fica guardado no cookie
        if (btn.dataset.sort === 'near' && !state.me) await locate({ fly: false });
        render();
        break;
      case 'mine': go('mine', null, isDesktop() ? null : 'open'); break;
      case 'delete-account': {
        if (!state.armedDelete) { state.armedDelete = true; render(); break; }   // toque duas vezes
        state.armedDelete = false;
        const a = Auth.current(); if (!a) break;
        const p = myPin(a);
        if (p && p.fromSuggestion) {                  // a abóbora volta a ser o alfinete dos visitantes
          Store.update(p.id, { kind: 'community', ownerId: null, title: '', desc: '', lightOff: false,
            status: p.fromSuggestion.status, cats: p.fromSuggestion.cats, fromSuggestion: null });
        } else if (p) Store.remove(p.id);
        myPins(a).forEach(q => Store.update(q.id, { createdBy: null }));   // os pins ficam no mapa, sem dono
        Auth.remove();
        renderPins(); toast(t('accountDeleted'));
        go('home', null, isDesktop() ? null : 'peek');
        break;
      }
      case 'sign-out':
        Auth.signOut(); toast(t('signedOut'));
        go('home', null, isDesktop() ? null : 'peek');
        break;
      case 'remove':
        if (state.armedRemove === id) {
          const p = Store.all().find(x => x.id === id);
          if (!p || !(isMine(p) || p.mine || isMySuggestion(p))) break;   // só o dono ou quem sugeriu
          const backToPin = isMine(p) && !!p.fromSuggestion;
          if (isMine(p)) Auth.update(acc => { if (acc.house) acc.house.halloween = false; });   // tirar do mapa = sair do Halloween
          if (backToPin) {
            // A abóbora veio de um alfinete de visitante: volta a ser alfinete, com as curtidas.
            // Assim o cadastro nunca serve para apagar o que os visitantes marcaram.
            Store.update(id, { kind: 'community', ownerId: null, title: '', desc: '', lightOff: false,
              status: p.fromSuggestion.status, cats: p.fromSuggestion.cats, fromSuggestion: null });
          } else Store.remove(id);
          state.armedRemove = null; select(null); renderPins();
          toast(backToPin ? t('removedToPin') : t('removed')); go('home', null, isDesktop() ? null : 'peek');
        } else { state.armedRemove = id; render(); }
        break;
    }
  });

  // Toque no mapa durante "adicionar": leva o ponto tocado para baixo da mira
  map.on('click', e => {
    if (state.view === 'add1') focusPoint(e.latlng, Math.max(map.getZoom(), 18));
  });

  el.locate.addEventListener('click', () => locate({ fly: true }));
  el.about.addEventListener('click', () => go('about', null, isDesktop() ? null : 'open'));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && state.view !== 'home') {
      if (state.view === 'add1' || state.view === 'add2') { state.draft = null; state.reg = null; }
      select(null); go('home', null, isDesktop() ? null : 'peek');
    }
  });

  // ---------------------------------------------------------------------------
  // 13. Filtros e idioma
  // ---------------------------------------------------------------------------
  function renderChips() {
    const f = activeFilters();
    el.chips.setAttribute('aria-label', t('filters'));
    el.chips.innerHTML =
      `<button type="button" class="chip chip-all" data-cat="" aria-pressed="${f.size === 0}">${t('allFilter')}</button>` +
      CATS.map(c => `<button type="button" class="chip" data-cat="${c.id}" style="--c:${c.color}" aria-pressed="${f.has(c.id)}">${svg(ICONS[c.id])}<span>${t('cat_' + c.id)}</span></button>`).join('');
  }
  el.chips.addEventListener('click', e => {
    const b = e.target.closest('.chip');
    if (!b) return;
    const id = b.dataset.cat;
    let f = Prefs.data.filters.slice();
    if (!id) f = [];
    else f = f.includes(id) ? f.filter(x => x !== id) : f.concat(id);
    Prefs.set('filters', f);
    renderChips(); renderPins();
    if (state.view === 'home') render();
  });

  // O site é só em inglês
  function applyLang() {
    document.documentElement.lang = 'en';
    document.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = t(n.dataset.i18n); });
    document.querySelectorAll('[data-i18n-aria]').forEach(n => { n.setAttribute('aria-label', t(n.dataset.i18nAria)); n.title = t(n.dataset.i18nAria); });
    el.map.setAttribute('aria-label', 'Halloween map');
  }

  // ---------------------------------------------------------------------------
  // 14. Aviso flutuante
  // ---------------------------------------------------------------------------
  let toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 4200);
  }

  window.addEventListener('resize', () => { layout(); map.invalidateSize(); positionCrosshair(); });

  // ---------------------------------------------------------------------------
  // 15. Início
  // ---------------------------------------------------------------------------
  Prefs.load();
  state.lang = 'en';
  // Depois que a época fecha, todas as abóboras, pins, votos e contas são apagados
  function wipeIfOver() {
    try {
      const stored = Number(localStorage.getItem(SEASON_KEY) || 0);
      const hasData = DATA_KEYS.some(k => localStorage.getItem(k) !== null);
      if (hasData && stored !== SEASON.year) DATA_KEYS.forEach(k => localStorage.removeItem(k));
      localStorage.setItem(SEASON_KEY, String(SEASON.year));
    } catch (e) { /* ok */ }
  }
  wipeIfOver();
  // Com a página aberta na hora do fechamento: apaga e recarrega
  setInterval(() => { if (!DEMO && nowDate() >= SEASON.close) { try { localStorage.removeItem(SEASON_KEY); } catch (e) {} location.reload(); } }, 60000);
  applyLang();
  layout();
  renderChips();
  renderPins(true);
  const firstVisit = !Prefs.data.intro;
  setSheet(firstVisit && !isDesktop() ? 'open' : 'peek');
  render();
  // Espera o layout assentar para enquadrar a cidade na área visível
  requestAnimationFrame(() => { layout(); map.invalidateSize(); fitStart(); });
  // As fontes da web mudam a altura da barra quando chegam
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  // Quem já permitiu a localização antes é localizado de novo, sem avisos
  if (Prefs.data.geo === 'yes') locate({ fly: true, quiet: true });

  // Ganchos para testes e para a futura troca de armazenamento
  window.Porchlight = { state, Prefs, Store, Auth, inUS, inArea, SEASON, map, focusPoint, buildRoute, top5, ranking, pinAllowance, myPins };   // usado pelos testes
})();
