(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;
  root.classList.add('js');

  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else node.setAttribute(k, v === true ? '' : String(v));
    }
    for (const ch of children) {
      if (ch !== undefined && ch !== null && ch !== false) node.append(ch);
    }
    return node;
  };

  const slug = (str, fallback) => {
    const s = String(str || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/[\s_-]+/g, '-');
    return s || fallback;
  };

  const pad2 = (num) => String(num).padStart(2, '0');

  const loadJson = async (path) => {
    try {
      const res = await fetch(path);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      console.warn(`Gagal memuat ${path}:`, err);
      return [];
    }
  };

  // Hero: pecah per huruf
  let n = 0;
  $$('[data-split]').forEach((node) => {
    const t = node.textContent;
    node.textContent = '';
    [...t].forEach((c) => {
      const s = document.createElement('span');
      s.className = 'ch';
      s.textContent = c;
      s.style.setProperty('--d', n++);
      s.setAttribute('aria-hidden', 'true');
      node.appendChild(s);
    });
  });
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('go')));

  // Hero: bobot dan lebar huruf mengikuti kursor, gelombang pelan saat diam
  const chs = $$('.hero .ch'), hero = $('.hero');
  const lvl = chs.map(() => 0);
  let px = 0, py = 0, last = -1e5, heroOn = true;
  if (rm) chs.forEach((c) => { c.style.fontVariationSettings = '"wght" 600,"wdth" 90'; });
  else {
    addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; last = performance.now(); }, { passive: true });
    new IntersectionObserver(([e]) => { heroOn = e.isIntersecting; }).observe(hero);
    const tick = (now) => {
      if (heroOn) {
        const live = now - last < 2500;
        chs.forEach((c, i) => {
          let tg;
          if (live) {
            const r = c.getBoundingClientRect();
            tg = clamp(1 - Math.hypot(px - (r.left + r.width / 2), py - (r.top + r.height / 2)) / 260);
          } else tg = (Math.sin(now / 650 + i * 0.55) + 1) / 2 * 0.55;
          lvl[i] += (tg - lvl[i]) * 0.12;
          c.style.fontVariationSettings = `"wght" ${(280 + lvl[i] * 560) | 0},"wdth" ${(78 + lvl[i] * 22) | 0}`;
        });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // Kalimat pembuka: kata menyala mengikuti scroll
  const scrub = $('.scrub');
  let words = [];
  if (scrub) {
    words = scrub.textContent.trim().split(/\s+/).map((w) => {
      const s = document.createElement('span');
      s.className = 'w';
      s.textContent = w;
      return s;
    });
    scrub.textContent = '';
    words.forEach((s, i) => { scrub.append(s, i < words.length - 1 ? ' ' : ''); });
  }

  // Render tautan dari object "links": { "Label": "URL" } (serta fallback repo/demo/link)
  const renderLinks = (item) => {
    const links = [];
    if (item.links && typeof item.links === 'object' && !Array.isArray(item.links)) {
      for (const [label, url] of Object.entries(item.links)) {
        if (typeof url === 'string' && url.trim()) {
          links.push(el('a', { href: url.trim(), rel: 'noopener', target: '_blank', text: label }));
        }
      }
    }
    if (item.repo) {
      links.push(el('a', { href: item.repo, rel: 'noopener', target: '_blank', text: 'Repositori' }));
    }
    if (item.demo) {
      links.push(el('a', { href: item.demo, rel: 'noopener', target: '_blank', text: 'Demo' }));
    }
    if (item.link) {
      links.push(el('a', { href: item.link, rel: 'noopener', target: '_blank', text: 'Link' }));
    }
    return links.length ? el('p', { class: 'lnk' }, links) : null;
  };

  // Lightbox untuk melihat screenshot ukuran penuh
  const lbImg = el('img', { class: 'lb-img', alt: '' });
  const lbCap = el('span', { class: 'lb-cap' });
  const lbCnt = el('span', { class: 'lb-cnt' });
  const lbPrev = el('button', { type: 'button', class: 'lb-btn', 'aria-label': 'Gambar sebelumnya', text: '‹' });
  const lbNext = el('button', { type: 'button', class: 'lb-btn', 'aria-label': 'Gambar berikutnya', text: '›' });
  const lbClose = el('button', { type: 'button', class: 'lb-btn lb-close', 'aria-label': 'Tutup pratinjau', text: '×' });
  const lb = el('dialog', { class: 'lb', 'aria-label': 'Pratinjau tangkapan layar' }, [
    lbClose,
    el('div', { class: 'lb-box' }, [
      lbImg,
      el('div', { class: 'lb-bar' }, [lbPrev, lbCap, lbCnt, lbNext]),
    ]),
  ]);
  document.body.append(lb);

  let lbState = { shots: [], title: '', idx: 0, onChange: null };
  const renderLb = () => {
    const { shots, title, idx } = lbState;
    if (!shots.length) return;
    const multi = shots.length > 1;
    lbImg.src = shots[idx];
    lbImg.alt = `Tangkapan layar ${title}${multi ? ` (${idx + 1}/${shots.length})` : ''}`;
    lbCap.textContent = title;
    lbCnt.textContent = `${idx + 1} / ${shots.length}`;
    lbCnt.hidden = !multi;
    lbPrev.hidden = !multi;
    lbNext.hidden = !multi;
  };
  const stepLb = (delta) => {
    if (lbState.shots.length < 2) return;
    lbState.idx = (lbState.idx + delta + lbState.shots.length) % lbState.shots.length;
    renderLb();
    if (lbState.onChange) lbState.onChange(lbState.idx);
  };
  const openLightbox = (shots, title, idx = 0, onChange = null) => {
    lbState = { shots, title, idx, onChange };
    renderLb();
    if (lb.showModal) lb.showModal();
    else lb.setAttribute('open', '');
  };
  const closeLightbox = () => {
    if (lb.open) lb.close();
  };
  lbPrev.addEventListener('click', () => stepLb(-1));
  lbNext.addEventListener('click', () => stepLb(1));
  lbClose.addEventListener('click', closeLightbox);
  lb.addEventListener('click', (e) => { if (e.target === lb) closeLightbox(); });
  lb.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); stepLb(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stepLb(1); }
  });

  // Render kotak screenshot (mendukung kosong, 1 gambar, atau banyak gambar)
  const renderShot = (item) => {
    const title = item.judul || 'proyek';
    const raw = Array.isArray(item.screenshot) ? item.screenshot : [item.screenshot];
    const shots = raw.filter((s) => typeof s === 'string' && s.trim()).map((s) => s.trim());

    if (!shots.length) return null;

    let idx = 0;
    const multi = shots.length > 1;
    const img = el('img', {
      src: shots[0],
      alt: `Tangkapan layar ${title}${multi ? ` (1/${shots.length})` : ''}`,
      loading: 'lazy',
    });
    const zoomBtn = el('button', {
      type: 'button',
      class: 'shot-zoom',
      'aria-label': `Perbesar tangkapan layar ${title}`,
    }, [img]);

    const wrap = el('div', { class: 'shot-ph' }, [zoomBtn]);
    let cntEl = null;

    const setIdx = (nextIdx) => {
      idx = (nextIdx + shots.length) % shots.length;
      img.src = shots[idx];
      img.alt = `Tangkapan layar ${title}${multi ? ` (${idx + 1}/${shots.length})` : ''}`;
      if (cntEl) cntEl.textContent = `${idx + 1} / ${shots.length}`;
    };

    zoomBtn.addEventListener('click', () => openLightbox(shots, title, idx, setIdx));

    if (multi) {
      const prevBtn = el('button', {
        type: 'button',
        class: 'shot-nav shot-prev',
        'aria-label': 'Gambar sebelumnya',
        text: '‹',
      });
      const nextBtn = el('button', {
        type: 'button',
        class: 'shot-nav shot-next',
        'aria-label': 'Gambar berikutnya',
        text: '›',
      });
      cntEl = el('span', { class: 'shot-cnt', text: `1 / ${shots.length}` });
      prevBtn.addEventListener('click', (e) => { e.stopPropagation(); setIdx(idx - 1); });
      nextBtn.addEventListener('click', (e) => { e.stopPropagation(); setIdx(idx + 1); });
      wrap.append(prevBtn, nextBtn, cntEl);
    }

    return wrap;
  };

  // Render proyek unggulan
  const renderProyek = (items) => {
    const sc = $('#proyek');
    const list = $('#proyek-list');
    const dotsWrap = $('.dots', sc);
    if (!sc || !list || !dotsWrap) return;

    list.textContent = '';
    dotsWrap.textContent = '';
    sc.style.setProperty('--n', Math.max(items.length, 1));

    items.forEach((item, i) => {
      const id = item.id || slug(item.judul, `proyek-${i + 1}`);
      const colorClass = item.warna || `c${(i % 4) + 1}`;
      const tags = Array.isArray(item.tags) ? item.tags.filter(Boolean) : [];

      const content = el('div', { class: 'ct' }, [
        el('h3', { text: item.judul || '' }),
        item.tipe && el('p', { class: 'meta', text: item.tipe }),
        item.deskripsi && el('p', { class: 'sum', text: item.deskripsi }),
        tags.length && el('ul', { class: 'pills' }, tags.map((t) => el('li', { text: t }))),
        renderLinks(item),
      ]);

      const shot = renderShot(item);
      const cardClass = shot ? `card ${colorClass}` : `card ${colorClass} no-shot`;

      list.append(el('article', { class: cardClass, id }, [content, shot]));
      dotsWrap.append(el('button', { type: 'button', 'aria-label': `Proyek ${i + 1}` }));
    });
  };

  // Render akordeon (eksperimen & kompetisi)
  const renderAccordion = (container, items, kind) => {
    if (!container) return;
    container.textContent = '';
    const usedIds = new Set();

    items.forEach((item, i) => {
      let id = item.id || slug(item.judul, `${kind}-${i + 1}`);
      if (usedIds.has(id)) id = `${id}-${i + 1}`;
      usedIds.add(id);

      const meta = kind === 'kompetisi'
        ? (item.penyelenggara || item.tipe || '')
        : (item.tipe || '');
      const poin = Array.isArray(item.poin) ? item.poin.filter(Boolean) : [];
      const tags = Array.isArray(item.tags) ? item.tags.filter(Boolean) : [];

      let stackText = '';
      if (kind === 'kompetisi') {
        const parts = [];
        if (item.bidang) parts.push(item.bidang);
        if (tags.length) parts.push(tags.join(', '));
        stackText = parts.join('. ');
      } else {
        stackText = tags.join(', ');
      }

      const bodyInner = el('div', { class: 'acc-in' }, [
        item.hasil && el('p', {}, [el('span', { class: 'res', text: item.hasil })]),
        item.deskripsi && el('p', { text: item.deskripsi }),
        poin.length && el('ul', {}, poin.map((p) => el('li', { text: p }))),
        stackText && el('p', { class: 'stack', text: stackText }),
        renderLinks(item),
      ]);

      const acc = el('div', { class: 'acc', id }, [
        el('button', { class: 'acc-btn', 'aria-expanded': 'false', 'aria-controls': `${id}-b` }, [
          el('span', { class: 't', text: item.judul || '' }),
          el('span', { class: 'm', text: meta }),
          el('span', { class: 'pl', 'aria-hidden': 'true' }),
        ]),
        el('div', { class: 'acc-body', id: `${id}-b` }, [
          el('div', { class: 'ov' }, [bodyInner]),
        ]),
      ]);

      container.append(acc);
    });
  };

  // Render keahlian
  const renderKeahlian = (items) => {
    const list = $('#keahlian-list');
    if (!list) return;
    list.textContent = '';

    items.forEach((group) => {
      const skills = Array.isArray(group.items) ? group.items.filter(Boolean) : [];
      list.append(
        el('div', {}, [
          el('h3', { text: group.kategori || '' }),
          el('ul', {}, skills.map((s) => el('li', { text: s }))),
        ])
      );
    });
  };

  // Delegasi klik akordeon
  ['#eksperimen-list', '#kompetisi-list'].forEach((sel) => {
    const wrap = $(sel);
    if (!wrap) return;
    wrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.acc-btn');
      if (!btn) return;
      const acc = btn.closest('.acc');
      const open = !acc.classList.contains('open');
      $$('.acc.open', acc.parentElement).forEach((o) => {
        o.classList.remove('open');
        $('.acc-btn', o).setAttribute('aria-expanded', 'false');
      });
      acc.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
  });

  // Folder proyek: scroll vertikal menggerakkan kartu secara horizontal, keluar dari folder dengan efek kipas
  const sc = $('.showcase'), track = $('.track'), cnt = $('.cnt');
  const fxMq = matchMedia('(min-width:900px) and (min-height:560px)');
  let cards = [], dots = [];
  let cur = 0, tgt = 0, hideX = 0, running = false;

  const measure = () => {
    if (!cards.length) return;
    hideX = $('.stage').clientWidth - $('.fold-front').offsetWidth - cards[0].offsetLeft + 12;
  };

  const place = () => {
    if (!cards.length) return;
    cards.forEach((c, i) => {
      const d = i - cur;
      let x = 0, y = 0, a = 0, s = 1, b = 1, o = 1;
      if (d > 0) {             // masih di dalam folder, meluncur keluar dan menimpa tumpukan
        const k = Math.min(d, 1);
        x = hideX * k; a = k * 8; o = d > 1.05 ? 0 : 1;
      } else if (d < 0) {      // tetap di tempat, tertimpa kartu baru seperti tumpukan kertas
        const q = Math.min(-d, 4);
        y = -q * 9; s = 1 - q * 0.025; b = 1 - q * 0.08;
        a = (i % 2 ? 1 : -1) * Math.min(q, 2) * 0.8;
      }
      c.style.transform = `translate3d(${x}px,${y}px,0) rotate(${a}deg) scale(${s})`;
      c.style.opacity = o;
      c.style.filter = b < 1 ? `brightness(${b})` : '';
      c.style.zIndex = i;
      c.inert = Math.abs(d) > 0.5;
    });
    const k = Math.round(cur);
    cnt.textContent = `${pad2(k + 1)} / ${pad2(cards.length)}`;
    dots.forEach((b, i) => b.setAttribute('aria-current', String(i === k)));
  };

  const loop = () => {
    cur += (tgt - cur) * 0.14;
    if (Math.abs(tgt - cur) < 0.002) cur = tgt;
    place();
    if (cur !== tgt) requestAnimationFrame(loop); else running = false;
  };
  const kick = () => { if (!running) { running = true; requestAnimationFrame(loop); } };

  // Kecilkan teks di dalam kartu bila isinya lebih panjang dari ruang yang tersedia
  const fit = () => cards.forEach((c) => {
    const ct = $('.ct', c);
    if (!ct) return;
    let f = 1;
    ct.style.setProperty('--fit', f);
    while (ct.scrollHeight > ct.clientHeight + 1 && f > 0.55) {
      f -= 0.04;
      ct.style.setProperty('--fit', f.toFixed(2));
    }
  });

  const setFx = () => {
    const on = fxMq.matches && !rm && cards.length > 0;
    sc.classList.toggle('fx', on);
    if (on) { measure(); fit(); place(); }
    else cards.forEach((c) => { c.style.cssText = ''; c.inert = false; $('.ct', c).style.removeProperty('--fit'); });
    sched();
  };

  // Pembaruan saat scroll
  const bar = $('#bar');
  const update = () => {
    const vh = innerHeight;
    const maxScroll = Math.max(1, document.body.scrollHeight - vh);
    bar.style.transform = `scaleX(${clamp(scrollY / maxScroll)})`;
    if (scrub) {
      const r = scrub.getBoundingClientRect();
      const p = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.35));
      words.forEach((w, i) => { w.style.opacity = rm ? 1 : 0.18 + 0.82 * clamp(p * words.length * 1.15 - i); });
    }
    if (sc.classList.contains('fx') && cards.length > 1) {
      const total = Math.max(1, track.offsetHeight - vh);
      tgt = clamp(-track.getBoundingClientRect().top / total) * (cards.length - 1);
      kick();
    }
  };
  let queued = false;
  function sched() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); } }
  addEventListener('scroll', sched, { passive: true });
  addEventListener('resize', () => { if (sc.classList.contains('fx')) { measure(); fit(); } sched(); });
  fxMq.addEventListener('change', setFx);

  // Email: tarikan magnetik dan salin
  const mail = $('.mail');
  if (mail && !rm) {
    mail.addEventListener('pointermove', (e) => {
      const r = mail.getBoundingClientRect();
      mail.style.transform = `translate(${((e.clientX - r.left) / r.width - 0.5) * 16}px,${((e.clientY - r.top) / r.height - 0.5) * 10}px)`;
    });
    mail.addEventListener('pointerleave', () => { mail.style.transform = ''; });
  }
  const copy = $('#copy');
  if (copy && navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText('novalnoval575@gmail.com'); copy.textContent = 'Email disalin'; }
      catch (_) { copy.textContent = 'Gagal, salin manual'; }
      setTimeout(() => { copy.textContent = 'Salin email'; }, 2000);
    });
  }

  // Muat seluruh data JSON lalu inisialisasi showcase
  const init = async () => {
    const [proyek, eksperimen, kompetisi, keahlian] = await Promise.all([
      loadJson('data/proyek.json'),
      loadJson('data/eksperimen.json'),
      loadJson('data/kompetisi.json'),
      loadJson('data/keahlian.json'),
    ]);

    renderProyek(proyek);
    renderAccordion($('#eksperimen-list'), eksperimen, 'eksperimen');
    renderAccordion($('#kompetisi-list'), kompetisi, 'kompetisi');
    renderKeahlian(keahlian);

    cards = $$('.card', sc);
    dots = $$('.dots button', sc);
    dots.forEach((b, i) => b.addEventListener('click', () => {
      const total = track.offsetHeight - innerHeight;
      const ratio = cards.length > 1 ? i / (cards.length - 1) : 0;
      scrollTo({
        top: track.getBoundingClientRect().top + scrollY + total * ratio,
        behavior: rm ? 'auto' : 'smooth',
      });
    }));

    setFx();
    update();
    if (document.fonts) {
      document.fonts.ready.then(() => { if (sc.classList.contains('fx')) { measure(); fit(); } });
    }

    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) target.scrollIntoView({ behavior: 'auto' });
    }
  };

  init();
})();
