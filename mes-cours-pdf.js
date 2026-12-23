// Cerveau Malin - tableaux lisibles + rubrique « Mes cours en PDF »
// Déjà inclus dans index.html : <script src="/mes-cours-pdf.js"></script>
(function () {
  'use strict';

  // ---------- 1) Fabrication du fichier PDF (une image JPEG par page) ----------
  function assembler(pages) {
    var enc = new TextEncoder();
    var morceaux = [];
    var longueur = 0;
    var positions = {};
    function ecrire(x) {
      var b = typeof x === 'string' ? enc.encode(x) : x;
      morceaux.push(b);
      longueur += b.length;
    }
    function debut(id) { positions[id] = longueur; ecrire(id + ' 0 obj\n'); }
    function fin() { ecrire('endobj\n'); }

    var n = pages.length;
    ecrire('%PDF-1.4\n');
    debut(1); ecrire('<< /Type /Catalog /Pages 2 0 R >>\n'); fin();
    var kids = [];
    for (var i = 0; i < n; i++) kids.push((3 + 3 * i) + ' 0 R');
    debut(2); ecrire('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>\n'); fin();
    for (var j = 0; j < n; j++) {
      var p = 3 + 3 * j;
      var pg = pages[j];
      debut(p);
      ecrire('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im' + j + ' ' + (p + 2) + ' 0 R >> >> /Contents ' + (p + 1) + ' 0 R >>\n');
      fin();
      var flux = 'q 595 0 0 842 0 0 cm /Im' + j + ' Do Q';
      debut(p + 1);
      ecrire('<< /Length ' + flux.length + ' >>\nstream\n' + flux + '\nendstream\n');
      fin();
      debut(p + 2);
      ecrire('<< /Type /XObject /Subtype /Image /Width ' + pg.l + ' /Height ' + pg.h +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + pg.octets.length + ' >>\nstream\n');
      ecrire(pg.octets);
      ecrire('\nendstream\n');
      fin();
    }
    var total = 2 + 3 * n;
    var xref = longueur;
    ecrire('xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n');
    for (var k = 1; k <= total; k++) {
      ecrire(('0000000000' + positions[k]).slice(-10) + ' 00000 n \n');
    }
    ecrire('trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    return new Blob(morceaux, { type: 'application/pdf' });
  }

  // ---------- 2) Lecture des tableaux écrits avec des barres « | a | b | » ----------
  function texteBrut(html) {
    return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
  }
  function estLigneTab(html) {
    var t = texteBrut(html);
    return t.length > 2 && t.charAt(0) === '|' && t.charAt(t.length - 1) === '|';
  }
  function estSeparateur(html) {
    return /^\|[\s:|\-\u2013\u2014]+\|$/.test(texteBrut(html));
  }
  function cellules(html) {
    var parts = html.trim().split('|');
    if (parts.length && texteBrut(parts[0]) === '') parts.shift();
    if (parts.length && texteBrut(parts[parts.length - 1]) === '') parts.pop();
    return parts.map(function (p) { return p.trim(); });
  }

  if (typeof window !== 'undefined') {
    window.CMPdf = { assembler: assembler, cellules: cellules, estLigneTab: estLigneTab, estSeparateur: estSeparateur, blocsEnTableaux: blocsEnTableaux, choisirTitre: choisirTitre, preparerSvg: preparerSvg };
  }
  if (typeof document === 'undefined') return;

  var SEL_BLOC = 'p,div,ul,ol,li,table,pre,h1,h2,h3,h4,h5,h6,blockquote';

  function lignesHtml(e) {
    return e.innerHTML.split(/<br\s*\/?>|\n/i).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function candidat(e) {
    if (e.nodeType !== 1 || e.tagName === 'TABLE' || e.querySelector(SEL_BLOC)) return false;
    var l = lignesHtml(e);
    return l.length > 0 && l.every(estLigneTab);
  }
  function construireTableau(lignes) {
    var bloc = document.createElement('div');
    bloc.className = 'cm-tableau-bloc';
    bloc.style.cssText = 'overflow-x:auto;margin:12px 0;-webkit-overflow-scrolling:touch';
    var t = document.createElement('table');
    t.className = 'cm-tableau';
    t.style.cssText = 'border-collapse:collapse;width:100%;font-size:.9em;line-height:1.45';
    var entete = cellules(lignes[0]);
    var nb = entete.length;
    function ligne(cels, th) {
      var tr = document.createElement('tr');
      for (var c = 0; c < nb; c++) {
        var cel = document.createElement(th ? 'th' : 'td');
        cel.innerHTML = cels[c] || '';
        cel.style.cssText = 'border:1px solid rgba(140,150,200,.45);padding:8px 10px;vertical-align:top;text-align:start;min-width:96px;' +
          (th ? 'background:rgba(111,123,255,.22);font-weight:700;' : '');
        tr.appendChild(cel);
      }
      return tr;
    }
    t.appendChild(ligne(entete, true));
    for (var k = 2; k < lignes.length; k++) t.appendChild(ligne(cellules(lignes[k]), false));
    bloc.appendChild(t);
    return bloc;
  }
  function convertirTableaux() {
    var log = document.getElementById('log');
    if (!log || log.innerHTML.indexOf('|') === -1) return;
    var parents = [log].concat([].slice.call(log.querySelectorAll('*')));
    parents.forEach(function (P) {
      if (!log.contains(P) || (P.closest && P.closest('.cm-tableau-bloc'))) return;
      var enfants = [].slice.call(P.children);
      var i = 0;
      while (i < enfants.length) {
        if (!candidat(enfants[i])) { i++; continue; }
        var run = [], lignes = [], j = i;
        while (j < enfants.length && candidat(enfants[j])) {
          run.push(enfants[j]);
          lignes = lignes.concat(lignesHtml(enfants[j]));
          j++;
        }
        if (lignes.length >= 3 && estSeparateur(lignes[1])) {
          P.insertBefore(construireTableau(lignes), run[0]);
          run.forEach(function (r) { P.removeChild(r); });
        }
        i = j;
      }
    });
  }

  // ---------- 2b) Schémas : le code SVG écrit par l'IA devient un vrai dessin ----------
  function preparerSvg(code) {
    // réparations courantes : « & » mal écrit, espaces insécables, parties inutiles ou dangereuses
    code = code.replace(/&nbsp;/g, '&#160;').replace(/&(?!#?[a-zA-Z0-9]+;)/g, '&amp;')
      .replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
    var finBalise = code.indexOf('>') + 1;
    if (!/xmlns\s*=/.test(code.slice(0, finBalise))) code = code.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    finBalise = code.indexOf('>') + 1;
    if (!/viewBox/i.test(code.slice(0, finBalise))) code = code.replace('<svg', '<svg viewBox="0 0 800 600"');
    return code;
  }
  function urlSvg(code) {
    // une image « data: » ne peut exécuter aucun script : le schéma est donc sans danger
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(preparerSvg(code));
  }
  function convertirUnSchema(P) {
    var enf = [].slice.call(P.children);
    var i = -1;
    for (var a = 0; a < enf.length; a++) {
      if (!enf[a].querySelector(SEL_BLOC) && enf[a].tagName !== 'IMG' && enf[a].textContent.indexOf('<svg') !== -1) { i = a; break; }
    }
    if (i < 0) return false;
    var texte = '', j = i, fini = false;
    for (; j < enf.length && j < i + 300; j++) {
      texte += (j > i ? '\n' : '') + enf[j].textContent;
      if (texte.indexOf('</svg>') !== -1) { fini = true; break; }
    }
    if (!fini) return false;
    var debut = texte.indexOf('<svg'), fin = texte.lastIndexOf('</svg>') + 6;
    var code = texte.slice(debut, fin);
    if (code.length > 200000) return false;
    var avant = texte.slice(0, debut).replace(/`{3}\w*/g, '').trim();
    var apres = texte.slice(fin).replace(/`{3}\w*/g, '').trim();

    var bloc = document.createElement('div');
    bloc.className = 'cm-schema-bloc';
    bloc.setAttribute('data-svg', code);
    bloc.style.cssText = 'margin:12px 0';
    var img = document.createElement('img');
    img.alt = 'Schéma';
    img.src = urlSvg(code);
    img.style.cssText = 'display:block;width:100%;height:auto;background:#fff;border-radius:14px;border:1px solid rgba(140,150,200,.45)';
    bloc.appendChild(img);

    var premier = enf[i];
    if (avant) { var pa = document.createElement('p'); pa.textContent = avant; P.insertBefore(pa, premier); }
    P.insertBefore(bloc, premier);
    if (apres) { var pb = document.createElement('p'); pb.textContent = apres; P.insertBefore(pb, premier); }
    // on retire les lignes du code et les marques ``` laissées autour
    if (i > 0 && /^`{3}\w*$/.test(enf[i - 1].textContent.trim())) P.removeChild(enf[i - 1]);
    for (var k = i; k <= j; k++) P.removeChild(enf[k]);
    if (j + 1 < enf.length && /^`{3}\w*$/.test(enf[j + 1].textContent.trim())) P.removeChild(enf[j + 1]);
    return true;
  }
  function convertirSchemas() {
    var log = document.getElementById('log');
    if (!log) return;
    var t = log.textContent;
    if (t.indexOf('<svg') === -1 || t.indexOf('</svg>') === -1) return;
    var parents = [log].concat([].slice.call(log.querySelectorAll('*')));
    parents.forEach(function (P) {
      if (!log.contains(P) || (P.closest && P.closest('.cm-schema-bloc, .cm-tableau-bloc'))) return;
      var garde = 0;
      while (garde++ < 10 && convertirUnSchema(P)) { /* un schéma après l'autre */ }
    });
  }

  // ---------- 3) Lecture du cours affiché (texte + tableaux) ----------
  function extraire(noeud, sortie) {
    if (noeud.nodeType === 3) {
      var t = noeud.nodeValue.trim();
      if (t) sortie.push({ t: 'texte', texte: t });
      return;
    }
    if (noeud.nodeType !== 1) return;
    if (/^(SCRIPT|STYLE|BUTTON)$/.test(noeud.tagName)) return;
    if (noeud.classList && noeud.classList.contains('cm-schema-bloc')) {
      var code = noeud.getAttribute('data-svg');
      if (code) sortie.push({ t: 'schema', svg: code });
      return;
    }
    if (noeud.classList && noeud.classList.contains('cm-tableau-bloc')) {
      var rows = [].slice.call(noeud.querySelectorAll('tr')).map(function (tr) {
        return [].slice.call(tr.children).map(function (td) { return td.innerText.trim(); });
      });
      if (rows.length) sortie.push({ t: 'table', rows: rows });
      return;
    }
    if (noeud.querySelector(SEL_BLOC)) {
      [].slice.call(noeud.childNodes).forEach(function (n) { extraire(n, sortie); });
      return;
    }
    var texte = (noeud.innerText || '').trim();
    if (!texte) return;
    sortie.push({ t: 'texte', texte: (noeud.tagName === 'LI' ? '\u2022 ' : '') + texte });
  }
  function texteDesBlocs(blocs) {
    return blocs.map(function (b) {
      if (b.t === 'schema') return '[schéma]';
      return b.t === 'table' ? b.rows.map(function (r) { return r.join(' | '); }).join('\n') : b.texte;
    }).join('\n');
  }

  // Transforme aussi en vrais tableaux les lignes « | a | b | » restées en texte
  function blocsEnTableaux(blocs) {
    var sortie = [], tampon = [];
    function vider() {
      if (tampon.length >= 3 && estSeparateur(tampon[1])) {
        sortie.push({
          t: 'table',
          rows: tampon.filter(function (_, i) { return i !== 1; }).map(function (l) {
            return cellules(l).map(function (c) { return texteBrut(c).replace(/\*\*|__/g, '').trim(); });
          })
        });
      } else {
        tampon.forEach(function (l) { sortie.push({ t: 'texte', texte: l }); });
      }
      tampon = [];
    }
    blocs.forEach(function (b) {
      if (b.t !== 'texte') { vider(); sortie.push(b); return; }
      b.texte.split(/\n+/).forEach(function (l) {
        l = l.trim();
        if (!l) return;
        if (estLigneTab(l)) tampon.push(l);
        else { vider(); sortie.push({ t: 'texte', texte: l }); }
      });
    });
    vider();
    return sortie;
  }
  // Le titre est la première vraie phrase (on saute « Je t'écoute… »)
  function choisirTitre(blocs) {
    var lignes = [];
    blocs.forEach(function (b) {
      if (b.t === 'texte') lignes.push(b.texte.split(/\n+/)[0].trim());
    });
    for (var i = 0; i < lignes.length; i++) {
      if (lignes[i].length >= 12 && !/(\u2026|\.\.\.)$/.test(lignes[i])) return lignes[i].slice(0, 70);
    }
    return (lignes[0] || 'Cours').slice(0, 70);
  }

  // ---------- 4) Mise en page du PDF (marche pour toutes les langues) ----------
  var L = 1190, H = 1684, MARGE = 100, TAILLE = 32, INTERLIGNE = 50;
  var CJK = '\\u3040-\\u30ff\\u3400-\\u9fff';
  var RE_MOTS = new RegExp('[' + CJK + ']|[^\\s' + CJK + ']+', 'g');
  var RE_CJK = new RegExp('^[' + CJK + ']$');
  var RE_RTL = /[\u0590-\u08FF]/;

  function decouper(ctx, texte, largeurMax) {
    var mots = texte.match(RE_MOTS) || [];
    var lignes = [];
    var ligne = '';
    function essai(prev, mot) {
      if (!prev) return mot;
      var colle = RE_CJK.test(mot) || RE_CJK.test(prev.slice(-1));
      return prev + (colle ? '' : ' ') + mot;
    }
    mots.forEach(function (mot) {
      var test = essai(ligne, mot);
      if (ctx.measureText(test).width <= largeurMax) { ligne = test; return; }
      if (ligne) lignes.push(ligne);
      ligne = '';
      if (ctx.measureText(mot).width > largeurMax) {
        for (var i = 0; i < mot.length; i++) {
          var t = ligne + mot[i];
          if (ctx.measureText(t).width > largeurMax && ligne) { lignes.push(ligne); ligne = mot[i]; }
          else ligne = t;
        }
      } else {
        ligne = mot;
      }
    });
    if (ligne) lignes.push(ligne);
    return lignes;
  }

  function chargerSchema(bloc) {
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () { bloc.img = im; res(); };
      im.onerror = function () { res(); };
      im.src = urlSvg(bloc.svg);
    });
  }
  function creerPDF(cours) {
    var blocs = blocsEnTableaux(cours.blocs || [{ t: 'texte', texte: cours.texte }]);
    return Promise.all(blocs.filter(function (b) { return b.t === 'schema'; }).map(chargerSchema))
      .then(function () { return dessinerPDF(cours, blocs); });
  }

  function dessinerPDF(cours, blocs) {
    var pages = [], canvas, ctx, y;

    function appliquer(rtl) {
      ctx.font = TAILLE + 'px sans-serif';
      ctx.fillStyle = '#1a1a2e';
      ctx.direction = rtl ? 'rtl' : 'ltr';
      ctx.textAlign = rtl ? 'right' : 'left';
    }
    function nouvellePage() {
      if (canvas) pages.push(canvas);
      canvas = document.createElement('canvas');
      canvas.width = L; canvas.height = H;
      ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, L, H);
      y = MARGE;
    }

    function dessinerSchema(bloc) {
      if (!bloc.img) return;
      var m = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(preparerSvg(bloc.svg));
      var ratio = m ? parseFloat(m[1]) / parseFloat(m[2]) : 4 / 3;
      if (!isFinite(ratio) || ratio <= 0) ratio = 4 / 3;
      var w = L - 2 * MARGE, h = w / ratio, hmax = H - 2 * MARGE - 80;
      if (h > hmax) { h = hmax; w = h * ratio; }
      if (y + h > H - MARGE - 40) nouvellePage();
      var x = MARGE + ((L - 2 * MARGE) - w) / 2;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, w, h);
      ctx.drawImage(bloc.img, x, y, w, h);
      ctx.strokeStyle = '#d9dcf5'; ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      y += h + 36;
    }

    function dessinerTableau(rows) {
      var nb = 0;
      rows.forEach(function (r) { nb = Math.max(nb, r.length); });
      if (!nb) return;
      var lw = Math.floor((L - 2 * MARGE) / nb), pad = 12, lh = 36, taille = 26;
      function mesurer(row, entete) {
        ctx.font = (entete ? 'bold ' : '') + taille + 'px sans-serif';
        ctx.direction = 'ltr';
        var cols = [], max = 1;
        for (var c = 0; c < nb; c++) {
          var l = decouper(ctx, String(row[c] || '').replace(/\s*\n\s*/g, ' '), lw - 2 * pad);
          if (!l.length) l = [''];
          cols.push(l);
          max = Math.max(max, l.length);
        }
        return { cols: cols, h: max * lh + 2 * pad };
      }
      function dessiner(m, entete) {
        for (var c = 0; c < nb; c++) {
          var x = MARGE + c * lw;
          ctx.fillStyle = entete ? '#e8eafd' : '#ffffff';
          ctx.fillRect(x, y, lw, m.h);
          ctx.strokeStyle = '#b8bde0'; ctx.lineWidth = 2;
          ctx.strokeRect(x, y, lw, m.h);
          var rtl = RE_RTL.test(m.cols[c].join(''));
          ctx.fillStyle = '#1a1a2e';
          ctx.font = (entete ? 'bold ' : '') + taille + 'px sans-serif';
          ctx.direction = rtl ? 'rtl' : 'ltr';
          ctx.textAlign = rtl ? 'right' : 'left';
          var tx = rtl ? x + lw - pad : x + pad;
          m.cols[c].forEach(function (l, i) { ctx.fillText(l, tx, y + pad + lh * (i + 1) - 8); });
        }
        y += m.h;
      }
      rows.forEach(function (row, idx) {
        var entete = idx === 0;
        var m = mesurer(row, entete);
        if (y + m.h > H - MARGE - 40) {
          nouvellePage();
          if (!entete) { var mh = mesurer(rows[0], true); dessiner(mh, true); }
          m = mesurer(row, entete);
        }
        dessiner(m, entete);
      });
      y += 36;
    }

    nouvellePage();
    ctx.direction = 'ltr'; ctx.textAlign = 'left';
    ctx.fillStyle = '#3b4bd6'; ctx.font = 'bold 44px sans-serif';
    ctx.fillText('Cerveau Malin', MARGE, y + 20);
    y += 80;
    var rtlTitre = RE_RTL.test(cours.titre);
    ctx.font = 'bold 38px sans-serif'; ctx.fillStyle = '#111111';
    ctx.direction = rtlTitre ? 'rtl' : 'ltr';
    ctx.textAlign = rtlTitre ? 'right' : 'left';
    decouper(ctx, cours.titre, L - 2 * MARGE).forEach(function (l) {
      ctx.fillText(l, rtlTitre ? L - MARGE : MARGE, y);
      y += 54;
    });
    ctx.direction = 'ltr'; ctx.textAlign = 'left';
    ctx.font = '26px sans-serif'; ctx.fillStyle = '#777777';
    ctx.fillText(new Date(cours.date).toLocaleDateString(), MARGE, y);
    y += 30;
    ctx.strokeStyle = '#d9dcf5'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(MARGE, y); ctx.lineTo(L - MARGE, y); ctx.stroke();
    y += 60;

    blocs.forEach(function (bloc) {
      if (bloc.t === 'table') { dessinerTableau(bloc.rows); return; }
      if (bloc.t === 'schema') { dessinerSchema(bloc); return; }
      bloc.texte.split(/\n+/).forEach(function (para) {
        para = para.trim();
        if (!para) return;
        var rtl = RE_RTL.test(para);
        appliquer(rtl);
        var x = rtl ? L - MARGE : MARGE;
        decouper(ctx, para, L - 2 * MARGE).forEach(function (ligne) {
          if (y > H - MARGE - 40) { nouvellePage(); appliquer(rtl); }
          ctx.fillText(ligne, x, y);
          y += INTERLIGNE;
        });
        y += 18;
      });
    });
    pages.push(canvas);

    pages.forEach(function (c, i) {
      var g = c.getContext('2d');
      g.direction = 'ltr'; g.textAlign = 'center';
      g.fillStyle = '#999999'; g.font = '24px sans-serif';
      g.fillText((i + 1) + ' / ' + pages.length, L / 2, H - 50);
    });

    return Promise.all(pages.map(function (c) {
      return new Promise(function (res, rej) {
        c.toBlob(function (b) {
          if (!b) return rej(new Error('image'));
          b.arrayBuffer().then(function (ab) { res({ octets: new Uint8Array(ab), l: L, h: H }); });
        }, 'image/jpeg', 0.85);
      });
    })).then(assembler);
  }

  // ---------- 5) Bibliothèque personnelle sur le téléphone (marche sans Internet) ----------
  var DB = 'cerveau-malin-cours-pdf', MAGASIN = 'cours';

  function ouvrirDB() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(MAGASIN, { keyPath: 'cle' }); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function enregistrer(cours) {
    return ouvrirDB().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(MAGASIN, 'readwrite');
        tx.objectStore(MAGASIN).put(cours);
        tx.oncomplete = res;
        tx.onerror = function () { rej(tx.error); };
      });
    });
  }
  function lister() {
    return ouvrirDB().then(function (db) {
      return new Promise(function (res, rej) {
        var r = db.transaction(MAGASIN).objectStore(MAGASIN).getAll();
        r.onsuccess = function () { res(r.result.sort(function (a, b) { return b.date - a.date; })); };
        r.onerror = function () { rej(r.error); };
      });
    });
  }
  function supprimer(cle) {
    return ouvrirDB().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(MAGASIN, 'readwrite');
        tx.objectStore(MAGASIN).delete(cle);
        tx.oncomplete = res;
        tx.onerror = function () { rej(tx.error); };
      });
    });
  }
  function hash(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return 'c' + (h >>> 0).toString(36);
  }

  // ---------- 6) Interface ----------
  function el(tag, css, texte) {
    var e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (texte) e.textContent = texte;
    return e;
  }
  function message(texte) {
    var m = el('div', 'position:fixed;left:50%;bottom:120px;transform:translateX(-50%);background:#1a1a2e;color:#fff;padding:12px 18px;border-radius:14px;z-index:10001;font:600 15px sans-serif;max-width:86%;text-align:center', texte);
    document.body.appendChild(m);
    setTimeout(function () { m.remove(); }, 2600);
  }
  function telecharger(blob, titre) {
    var nom = (titre.replace(/[^\w\u00C0-\u024F\u0400-\u04FF\u0600-\u06FF -]+/g, '').trim().slice(0, 40) || 'cours') + '.pdf';
    var fichier = new File([blob], nom, { type: 'application/pdf' });
    var dansApp = /; wv\)/.test(navigator.userAgent);
    if (dansApp && navigator.canShare && navigator.canShare({ files: [fichier] })) {
      return navigator.share({ files: [fichier], title: nom }).catch(function () {});
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = nom;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  function enregistrerCoursActuel() {
    var log = document.getElementById('log');
    if (!log) return;
    try { convertirTableaux(); convertirSchemas(); } catch (e) {}
    var blocs = [];
    extraire(log, blocs);
    var texte = texteDesBlocs(blocs).trim();
    if (texte.length < 60) return;
    var titre = choisirTitre(blocs);
    var nbTab = blocsEnTableaux(blocs).filter(function (b) { return b.t === 'table'; }).length;
    var nbSch = blocs.filter(function (b) { return b.t === 'schema'; }).length;
    var info = (nbTab ? ' · ' + nbTab + (nbTab > 1 ? ' tableaux' : ' tableau') : '') +
      (nbSch ? ' · ' + nbSch + (nbSch > 1 ? ' schémas' : ' schéma') : '');
    enregistrer({ cle: hash(texte.slice(0, 120)), titre: titre, texte: texte, blocs: blocs, date: Date.now() })
      .then(function () { message('✅ Cours enregistré' + info); })
      .catch(function () { message('Impossible d\u2019enregistrer le cours'); });
  }

  function ouvrirRubrique() {
    var ancien = document.getElementById('cm-pdf-fond');
    if (ancien) ancien.remove();
    var fond = el('div', 'position:fixed;inset:0;z-index:10000;background:#f6f7fc;overflow:auto;padding:0 16px 40px;font-family:inherit');
    fond.id = 'cm-pdf-fond';
    var entete = el('div', 'display:flex;align-items:center;justify-content:space-between;padding:18px 0;position:sticky;top:0;background:#f6f7fc');
    entete.appendChild(el('div', 'font:800 22px sans-serif;color:#1a1a2e', '📄 Mes cours en PDF'));
    var fermer = el('button', 'border:0;background:#e6e8fb;color:#3b4bd6;font:700 18px sans-serif;border-radius:12px;padding:8px 14px', '✕');
    fermer.onclick = function () { fond.remove(); };
    entete.appendChild(fermer);
    fond.appendChild(entete);
    var liste = el('div', '');
    fond.appendChild(liste);
    document.body.appendChild(fond);

    function afficher() {
      lister().then(function (cours) {
        liste.innerHTML = '';
        if (!cours.length) {
          liste.appendChild(el('div', 'background:#e8eafd;color:#1a1a2e;border-radius:18px;padding:18px;font:16px/1.5 sans-serif',
            'Aucun cours enregistré pour le moment. Après un cours, appuie sur « Enregistrer ce cours en PDF » sous la conversation.'));
          return;
        }
        cours.forEach(function (c) {
          var carte = el('div', 'background:#fff;border:1px solid #e0e3f5;border-radius:20px;padding:16px;margin-bottom:12px');
          carte.appendChild(el('div', 'font:700 17px/1.4 sans-serif;color:#1a1a2e;margin-bottom:4px', c.titre));
          carte.appendChild(el('div', 'font:14px sans-serif;color:#777;margin-bottom:12px', new Date(c.date).toLocaleDateString()));
          var rangee = el('div', 'display:flex;gap:10px');
          var bPdf = el('button', 'flex:1;border:0;background:#3b4bd6;color:#fff;font:700 16px sans-serif;border-radius:14px;padding:12px', '📥 Télécharger le PDF');
          bPdf.onclick = function () {
            bPdf.disabled = true; bPdf.textContent = 'Création du PDF…';
            creerPDF(c).then(function (blob) { return telecharger(blob, c.titre); })
              .catch(function () { message('Erreur pendant la création du PDF'); })
              .then(function () { bPdf.disabled = false; bPdf.textContent = '📥 Télécharger le PDF'; });
          };
          var bSup = el('button', 'border:1px solid #e0e3f5;background:#fff;color:#c0392b;font:700 16px sans-serif;border-radius:14px;padding:12px 16px', '🗑');
          var confirme = false;
          bSup.onclick = function () {
            if (!confirme) { confirme = true; bSup.textContent = 'Sûr ?'; setTimeout(function () { confirme = false; bSup.textContent = '🗑'; }, 3000); return; }
            supprimer(c.cle).then(afficher);
          };
          rangee.appendChild(bPdf); rangee.appendChild(bSup);
          carte.appendChild(rangee);
          liste.appendChild(carte);
        });
      });
    }
    afficher();
  }

  function insererBoutonMenu() {
    if (document.getElementById('cm-btn-pdf')) return;
    var boutons = document.querySelectorAll('button, a');
    var ref = null;
    for (var i = 0; i < boutons.length; i++) {
      if (/inviter|invite|davet|пригласить|邀请|ادع/i.test(boutons[i].textContent)) { ref = boutons[i]; break; }
    }
    if (!ref || !ref.parentNode) return;
    var b = document.createElement(ref.tagName);
    b.id = 'cm-btn-pdf';
    b.className = ref.className;
    b.style.cssText = ref.style.cssText;
    b.textContent = '📄 Mes cours en PDF';
    b.onclick = function (ev) { ev.preventDefault(); ouvrirRubrique(); };
    ref.parentNode.insertBefore(b, ref.nextSibling);
  }

  function majBoutonEnregistrer() {
    var log = document.getElementById('log');
    if (!log || !log.parentNode) return;
    var b = document.getElementById('cm-btn-save');
    if (!b) {
      b = el('button', 'display:none;width:100%;box-sizing:border-box;margin:12px 0;padding:14px;border:2px solid #6f7bff;background:transparent;color:#6f7bff;font:700 16px sans-serif;border-radius:18px');
      b.id = 'cm-btn-save';
      b.type = 'button';
      b.textContent = '📄 Enregistrer ce cours en PDF';
      b.onclick = enregistrerCoursActuel;
      log.parentNode.insertBefore(b, log.nextSibling);
    }
    var visible = log.getClientRects().length > 0 && log.innerText.trim().length >= 60;
    b.style.display = visible ? 'block' : 'none';
  }

  // ---------- 7) Rappels : bouton « Activer les rappels » (notifications OneSignal) ----------
  var os = null; // objet OneSignal, quand il est prêt
  var dansWebView = /; wv\)/.test(navigator.userAgent);

  function rappelsPossibles() {
    return !dansWebView && 'Notification' in window && 'serviceWorker' in navigator;
  }
  function etatRappels() {
    if (!rappelsPossibles()) return 'indisponible';
    if (Notification.permission === 'denied') return 'bloque';
    if (Notification.permission === 'granted') {
      try { if (os && os.User.PushSubscription.optedIn === false) return 'inactif'; } catch (e) {}
      return 'actif';
    }
    return 'a_activer';
  }
  var LIBELLES = {
    a_activer: '🔔 Activer les rappels',
    actif: '✅ Rappels activés',
    inactif: '🔔 Réactiver les rappels',
    bloque: '🔕 Rappels bloqués : voir comment',
    indisponible: '🔔 Rappels : ouvre le site dans Chrome'
  };
  function infoRappels(texte) {
    var ancien = document.getElementById('cm-rappels-info');
    if (ancien) ancien.remove();
    var fond = el('div', 'position:fixed;inset:0;z-index:10002;background:rgba(10,12,30,.7);display:flex;align-items:center;justify-content:center;padding:20px');
    fond.id = 'cm-rappels-info';
    var carte = el('div', 'background:#fff;color:#1a1a2e;border-radius:20px;padding:20px;max-width:420px;width:100%;font:16px/1.5 sans-serif');
    carte.appendChild(el('div', 'font:800 19px sans-serif;margin-bottom:8px', '🔔 Rappels'));
    carte.appendChild(el('div', '', texte));
    var ok = el('button', 'margin-top:16px;width:100%;border:0;background:#3b4bd6;color:#fff;font:700 16px sans-serif;border-radius:14px;padding:12px', 'OK');
    ok.onclick = function () { fond.remove(); };
    carte.appendChild(ok);
    fond.appendChild(carte);
    document.body.appendChild(fond);
  }
  function cliquerRappels(ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    var e = etatRappels();
    if (e === 'indisponible') {
      return infoRappels('Les rappels marchent dans Chrome sur Android : ouvre cerveau-malin.github.io dans Chrome, puis appuie sur « Activer les rappels ». Sur iPhone, ajoute d\u2019abord le site à l\u2019écran d\u2019accueil.');
    }
    if (e === 'bloque') {
      return infoRappels('Les notifications sont bloquées pour ce site. Touche l\u2019icône à gauche de l\u2019adresse (ou les 3 points, puis « Infos du site »), puis Autorisations > Notifications > Autoriser. Reviens ensuite ici.');
    }
    if (e === 'actif') return message('✅ Tes rappels sont déjà activés');
    if (!os) return message('Patiente quelques secondes, puis réessaie…');
    var action;
    try {
      action = e === 'inactif' ? os.User.PushSubscription.optIn() : os.Notifications.requestPermission();
    } catch (err) { return message('Impossible d\u2019activer les rappels'); }
    Promise.resolve(action).then(function () {
      setTimeout(function () {
        majBoutonRappels();
        if (etatRappels() === 'actif') message('✅ Rappels activés');
      }, 1200);
    }).catch(function () { message('Impossible d\u2019activer les rappels'); });
  }
  function majBoutonRappels() {
    var ref = document.getElementById('cm-btn-pdf');
    if (!ref || !ref.parentNode) return;
    var b = document.getElementById('cm-btn-rappels');
    if (!b) {
      b = document.createElement(ref.tagName);
      b.id = 'cm-btn-rappels';
      b.className = ref.className;
      b.style.cssText = ref.style.cssText;
      if (b.tagName === 'BUTTON') b.type = 'button';
      b.onclick = cliquerRappels;
      ref.parentNode.insertBefore(b, ref.nextSibling);
    }
    var texte = LIBELLES[etatRappels()];
    if (b.textContent !== texte) b.textContent = texte;
  }
  // Petite invitation, une fois tous les 3 jours au plus
  function proposerRappels() {
    if (etatRappels() !== 'a_activer' || document.getElementById('cm-rappels-banniere')) return;
    try {
      var vu = +localStorage.getItem('cm_rappels_vu') || 0;
      if (Date.now() - vu < 3 * 86400000) return;
      localStorage.setItem('cm_rappels_vu', String(Date.now()));
    } catch (e) {}
    var b = el('div', 'position:fixed;left:12px;right:12px;top:calc(12px + env(safe-area-inset-top,0px));z-index:9990;background:#1a1a2e;color:#fff;border-radius:18px;padding:14px 16px;font:15px/1.4 sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)');
    b.id = 'cm-rappels-banniere';
    b.appendChild(el('div', 'font-weight:700;margin-bottom:4px', '🔔 Rappels d\u2019étude'));
    b.appendChild(el('div', 'opacity:.9;margin-bottom:10px', 'Reçois un petit rappel pour réviser, chaque jour.'));
    var rangee = el('div', 'display:flex;gap:10px');
    var oui = el('button', 'flex:1;border:0;background:#6f7bff;color:#fff;font:700 15px sans-serif;border-radius:12px;padding:10px', 'Activer');
    var non = el('button', 'border:1px solid #4a5090;background:transparent;color:#fff;font:600 15px sans-serif;border-radius:12px;padding:10px 14px', 'Plus tard');
    oui.onclick = function () { b.remove(); cliquerRappels(); };
    non.onclick = function () { b.remove(); };
    rangee.appendChild(oui);
    rangee.appendChild(non);
    b.appendChild(rangee);
    document.body.appendChild(b);
  }

  function miseAJour() {
    try { convertirTableaux(); } catch (e) {}
    try { convertirSchemas(); } catch (e) {}
    insererBoutonMenu();
    majBoutonRappels();
    majBoutonEnregistrer();
  }

  function demarrer() {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(function (OneSignal) {
      os = OneSignal;
      try { OneSignal.User.PushSubscription.addEventListener('change', majBoutonRappels); } catch (e) {}
      majBoutonRappels();
    });
    setTimeout(proposerRappels, 15000);
    miseAJour();
    var t = null;
    new MutationObserver(function () {
      if (t) return;
      t = setTimeout(function () { t = null; miseAJour(); }, 400);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    setInterval(majBoutonEnregistrer, 1500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();
