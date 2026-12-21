/* Live 2026-27 standings.
   Reads the recap spreadsheet (live/2026-27_Recap_Sheet.xlsx, or a published Google Sheet
   if live/config.json names one), works out every player's points from the WIN column,
   and fills in any element marked data-live on the page. */
(function () {
  var NAMES = { 'Papa': 'Mike Hartley' };            // spreadsheet name -> site name
  var LINKS = { 'Mike Hartley': 'mike-hartley', 'Mike Hess': 'mike-hess' };
  var nodes = document.querySelectorAll('[data-live]');
  if (!nodes.length) return;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function txt(v) { return String(v == null ? '' : v).trim(); }
  function slug(n) { return LINKS[n] || n.toLowerCase().replace(/\s+/g, '-'); }
  function setAll(key, html) { document.querySelectorAll('[data-live="' + key + '"]').forEach(function (n) { n.innerHTML = html; }); }

  function waitForXLSX(cb, tries) {
    if (window.XLSX) return cb();
    if ((tries || 0) > 100) return;
    setTimeout(function () { waitForXLSX(cb, (tries || 0) + 1); }, 50);
  }

  function parseSheet(rows) {
    var h = -1, i, j;
    for (i = 0; i < Math.min(rows.length, 15) && h < 0; i++)
      for (j = 0; j < rows[i].length; j++)
        if (/^(win|winner)$/i.test(txt(rows[i][j]))) { h = i; break; }
    if (h < 0) return null;
    var hd = rows[h].map(txt), col = {};
    hd.forEach(function (c, k) {
      var l = c.toLowerCase();
      if (l === '#') col.n = k;
      else if (l === 'date') col.date = k;
      else if (l === 'bowl') col.bowl = k;
      else if (l === 'team 1') col.t1 = k;
      else if (l === 'team 2') col.t2 = k;
      else if ((l === 'win' || l === 'winner') && col.win == null) col.win = k;
      else if (/^pts/.test(l) && col.win != null && col.pts == null) col.pts = k;
    });
    if (col.bowl == null || col.win == null) return null;
    // abbreviation columns: the cell right after each team column, if it is short codes
    col.a1 = col.t1 != null ? col.t1 + 1 : null;
    col.a2 = col.t2 != null ? col.t2 + 1 : null;
    var start = (col.pts != null ? col.pts : col.win) + 1, players = [];
    for (j = start; j < hd.length; j++) {
      var c = hd[j];
      if (!c || /^(pk|pts|pick split)/i.test(c)) continue;
      players.push({ col: j, label: c, name: NAMES[c] || c });
    }
    var games = [], tb = {};
    for (i = h + 1; i < rows.length; i++) {
      var r = rows[i], bowl = txt(r[col.bowl]);
      var lead = r.slice(0, 6).map(txt).join(' ');
      if (/tie.?break/i.test(lead)) {
        players.forEach(function (p) { var v = txt(r[p.col]) || txt(r[p.col + 1]); if (v) tb[p.name] = v; });
        continue;
      }
      if (/total/i.test(bowl)) continue;
      var num = col.n != null ? parseFloat(txt(r[col.n])) : NaN;
      if (!bowl || isNaN(num)) continue;
      var g = {
        n: num, bowl: bowl, date: col.date != null ? txt(r[col.date]) : '',
        t1: col.t1 != null ? txt(r[col.t1]) : '', t2: col.t2 != null ? txt(r[col.t2]) : '',
        a1: col.a1 != null ? txt(r[col.a1]).toUpperCase() : '', a2: col.a2 != null ? txt(r[col.a2]).toUpperCase() : '',
        win: txt(r[col.win]).toUpperCase(), pts: parseFloat(txt(r[col.pts])) || 1, picks: {}
      };
      players.forEach(function (p) { g.picks[p.name] = txt(r[p.col]).toUpperCase(); });
      games.push(g);
    }
    return games.length ? { players: players, games: games, tb: tb } : null;
  }

  function pickWorkbook(wb) {
    var names = wb.SheetNames.slice().sort(function (a, b) { return (/master/i.test(b) ? 1 : 0) - (/master/i.test(a) ? 1 : 0); });
    for (var k = 0; k < names.length; k++) {
      var rows = XLSX.utils.sheet_to_json(wb.Sheets[names[k]], { header: 1, raw: false, defval: '' });
      var d = parseSheet(rows);
      if (d) return d;
    }
    return null;
  }

  function teamName(g, code) {
    if (!code) return '';
    var strip = function (t) { return t.replace(/^#\d+\s*/, ''); };
    if (code === g.a1) return strip(g.t1);
    if (code === g.a2) return strip(g.t2);
    return code;
  }

  function render(d, source, when) {
    var totals = {}, decided = 0, left = 0;
    d.players.forEach(function (p) { totals[p.name] = 0; });
    d.games.forEach(function (g) {
      if (g.win) { decided++; d.players.forEach(function (p) { if (g.picks[p.name] && g.picks[p.name] === g.win) totals[p.name] += g.pts; }); }
      else left += g.pts;
    });
    var order = d.players.map(function (p) { return p.name; }).sort(function (a, b) { return totals[b] - totals[a] || a.localeCompare(b); });
    var rows = order.map(function (n) {
      var rank = 1 + order.filter(function (m) { return totals[m] > totals[n]; }).length;
      return '<tr><td>' + rank + '</td><th scope="row"><a href="players.html#' + slug(n) + '" style="color:inherit;text-decoration:none">' + esc(n) + '</a></th><td class="num"><strong>' + totals[n] + '</strong></td></tr>';
    }).join('');
    setAll('standings', rows);
    var top = totals[order[0]], leaders = order.filter(function (n) { return totals[n] === top; });
    setAll('leader', esc(leaders.join(', ')) + ' (' + top + ')');
    var status = decided === d.games.length
      ? 'Final: all ' + d.games.length + ' games decided.'
      : decided + ' of ' + d.games.length + ' games decided, ' + left + ' points still to play for.';
    var whenTxt = when ? ' Sheet updated ' + when.toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) + '.' : '';
    setAll('status', 'Live from the ' + esc(source) + ': ' + status + whenTxt);
    setAll('statusbox', '<strong>Live from the ' + esc(source) + '.</strong> ' + status + whenTxt + ' Ties are broken by the tie-breaker at the end of the season.');

    var grid = document.querySelector('[data-live="grid"]');
    if (grid) {
      var head = '<tr><th scope="col">Game</th><th scope="col">Result</th>' + d.players.map(function (p) {
        return '<th scope="col" class="pl">' + esc(p.name.replace('Mike Hartley', 'Mike H.')) + '</th>'; }).join('') + '</tr>';
      var body = d.games.map(function (g) {
        var res = g.win ? esc(teamName(g, g.win)) + ' won' : '<span class="dim">To be played</span>';
        var teams = (g.t1 && g.t2) ? esc(g.t1) + ' vs ' + esc(g.t2) : '';
        var cells = d.players.map(function (p) {
          var k = g.picks[p.name];
          if (!k) return '<td class="g n">·</td>';
          var cls = !g.win ? 'p' : (k === g.win ? 'r' : 'w');
          return '<td class="g ' + cls + '" title="' + esc(teamName(g, k)) + '">' + esc(k) + '</td>';
        }).join('');
        return '<tr><th scope="row" class="gm">' + esc(g.bowl) + '<small>' + esc(g.date) + (g.pts !== 1 ? ' · ' + g.pts + ' pts' : '') + '</small><small>' + teams + '</small></th><td class="res">' + res + '</td>' + cells + '</tr>';
      }).join('');
      var foot = '<tr><th scope="row">Total</th><td></td>' + d.players.map(function (p) { return '<td>' + totals[p.name] + '</td>'; }).join('') + '</tr>';
      if (Object.keys(d.tb).length) foot += '<tr><th scope="row" style="font-weight:600">Tie-breaker</th><td></td>' + d.players.map(function (p) { return '<td style="font-weight:400">' + esc(d.tb[p.name] || '') + '</td>'; }).join('') + '</tr>';
      grid.innerHTML = '<thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + foot + '</tfoot>';
    }
  }

  function load() {
    fetch('live/config.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .catch(function () { return {}; })
      .then(function (cfg) {
        var xlsx = cfg.xlsx || 'live/2026-27_Recap_Sheet.xlsx';
        var fromXlsx = function () {
          return fetch(xlsx + '?v=' + Date.now(), { cache: 'no-store' }).then(function (r) {
            if (!r.ok) throw new Error('no sheet');
            var lm = r.headers.get('last-modified');
            return r.arrayBuffer().then(function (b) { return { wb: XLSX.read(b, { type: 'array' }), source: 'recap sheet', when: lm ? new Date(lm) : null }; });
          });
        };
        var p = cfg.google_sheet_csv
          ? fetch(cfg.google_sheet_csv, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.text(); })
              .then(function (t) { return { wb: XLSX.read(t, { type: 'string' }), source: 'Google Sheet', when: null }; })
              .catch(fromXlsx)
          : fromXlsx();
        return p;
      })
      .then(function (x) {
        var d = pickWorkbook(x.wb);
        if (d) render(d, x.source, x.when);
      })
      .catch(function () { /* keep the standings built into the page */ });
  }
  waitForXLSX(load);
})();
