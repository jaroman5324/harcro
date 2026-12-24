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

  // ---- live scores (ESPN's public scoreboard) ----
  var ALIAS = { 'ole miss': ['mississippi'], 'mississippi': ['ole miss'], 'ucf': ['central florida'], 'usc': ['southern california'],
    'uconn': ['connecticut'], 'smu': ['southern methodist'], 'tcu': ['texas christian'], 'byu': ['brigham young'], 'lsu': ['louisiana state'],
    'miami': ['miami fl', 'miami (fl)'], 'nc state': ['north carolina state'], 'pitt': ['pittsburgh'], 'unlv': ['nevada las vegas'] };
  function norm(t) { return String(t || '').replace(/^#\d+\s*/, '').toLowerCase().replace(/[^a-z0-9() ]/g, '').replace(/\s+/g, ' ').trim(); }
  function names(t) { var n = norm(t); return [n].concat(ALIAS[n] || []); }
  function sameTeam(sheetName, team) {
    var c = [team.location, team.displayName, team.shortDisplayName, team.name, team.abbreviation].map(norm);
    return names(sheetName).some(function (n) { return c.indexOf(n) >= 0; });
  }
  function sheetDate(md) {
    var m = String(md || '').match(/(\d+)\/(\d+)/); if (!m) return null;
    var mo = +m[1], yr = mo >= 8 ? 2026 : 2027; return new Date(yr, mo - 1, +m[2]);
  }
  var LIVE = { events: null, at: null, failed: false };
  function getJSON(url) { return fetch(url, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }); }
  function fetchScores() {
    // 1) straight from ESPN; 2) if the browser can't reach it, the copy GitHub saves every 10 minutes
    var url = 'https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?dates=2026&seasontype=3&groups=80&limit=300';
    return getJSON(url).then(function (j) { LIVE.via = 'ESPN'; return j; })
      .catch(function () { return getJSON('live/scores.json?t=' + Date.now()).then(function (j) { LIVE.via = 'saved'; return j; }); })
      .then(function (j) { LIVE.events = j.events || []; LIVE.at = new Date(); LIVE.failed = false; })
      .catch(function () { LIVE.failed = true; });
  }
  function applyScores(d) {
    d.games.forEach(function (g) { g.live = null; g.auto = false; g.score = null; });
    for (var pass = 0; pass < 3; pass++) applyOnce(d);
  }
  function applyOnce(d) {
    var byBowl = {};
    d.games.forEach(function (g) { var k = g.bowl.toLowerCase().split(/[ (]/)[0]; byBowl[k] = g; });
    d.games.forEach(function (g) {
      g.n1 = g.t1; g.n2 = g.t2; g.c1 = g.a1; g.c2 = g.a2;
      [1, 2].forEach(function (i) {               // "Winner Peach" -> the Peach Bowl's winner
        var m = String(g['t' + i]).match(/^Winner (\S+)/i);
        if (!m) return;
        var src = byBowl[m[1].toLowerCase()];
        if (src && src.win) { g['c' + i] = src.win; g['n' + i] = src.win === src.c1 ? src.n1 : src.win === src.c2 ? src.n2 : src.win; }
      });
    });
    if (!LIVE.events) return;
    d.games.forEach(function (g) {
      if (/^Winner /i.test(g.n1) || /^Winner /i.test(g.n2)) return;
      var when = sheetDate(g.date), ev = null;
      LIVE.events.some(function (e) {
        var cs = e.competitions[0].competitors; if (cs.length !== 2) return false;
        if (when && Math.abs(new Date(e.date) - when) > 4 * 864e5) return false;
        var a = sameTeam(g.n1, cs[0].team) && sameTeam(g.n2, cs[1].team), b = sameTeam(g.n1, cs[1].team) && sameTeam(g.n2, cs[0].team);
        if (a || b) { ev = e; return true; } return false;
      });
      if (!ev) return;
      var cs = ev.competitions[0].competitors, st = ev.status.type;
      var one = sameTeam(g.n1, cs[0].team) ? cs[0] : cs[1], two = one === cs[0] ? cs[1] : cs[0];
      g.score = { s1: one.score, s2: two.score };
      if (st.state === 'in') g.live = (st.shortDetail || 'In progress');
      if (st.completed && !g.win) {
        if (one.winner) { g.win = g.c1; g.auto = true; } else if (two.winner) { g.win = g.c2; g.auto = true; }
      }
    });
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
    var autoN = d.games.filter(function (g) { return g.auto; }).length, liveN = d.games.filter(function (g) { return g.live; }).length;
    var whenTxt = (autoN ? ' ' + autoN + ' result' + (autoN > 1 ? 's' : '') + ' filled in from live scores.' : '') +
      (liveN ? ' ' + liveN + ' game' + (liveN > 1 ? 's' : '') + ' in progress.' : '') +
      (LIVE.at ? ' Live scores checked ' + LIVE.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + (LIVE.via === 'saved' ? ' (saved copy)' : '') + '.' : (LIVE.failed ? ' Couldn\'t reach live scores, so this shows the recap sheet only.' : '')) +
      (when ? ' Sheet updated ' + when.toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) + '.' : '');
    setAll('status', 'Live from the ' + esc(source) + ' and live scores: ' + status + whenTxt + ' <button type="button" data-refresh class="pill" style="margin-left:6px;padding:4px 12px;font-size:14px">Refresh scores</button>');
    setAll('statusbox', '<strong>Live from the ' + esc(source) + ' and live scores.</strong> ' + status + whenTxt + ' Ties are broken by the tie-breaker at the end of the season. <button type="button" data-refresh class="pill" style="margin-left:6px;padding:4px 12px;font-size:14px">Refresh scores</button>');
    document.querySelectorAll('[data-refresh]').forEach(function (b) { b.onclick = function () { b.disabled = true; b.textContent = 'Checking…'; refresh(); }; });

    // teams that can still be in each game: a pick of a team already knocked out counts as a loss now
    var byBowl = {};
    d.games.forEach(function (g) { byBowl[g.bowl.toLowerCase().split(/[ (]/)[0]] = g; });
    function poss(g, depth) {
      if (g.win) return [g.win];
      if (depth > 5) return null;
      var out = [];
      for (var i = 1; i <= 2; i++) {
        var m = String(g['t' + i] || '').match(/^Winner (\S+)/i);
        if (m) {
          var src = byBowl[m[1].toLowerCase()], ps = src ? poss(src, depth + 1) : null;
          if (!ps) return null; out = out.concat(ps);
        } else if (g['a' + i]) out.push(String(g['a' + i]).toUpperCase());
        else return null;
      }
      return out;
    }
    function isOut(g, k) { if (g.win) return false; var ps = poss(g, 0); return !!ps && ps.indexOf(k) < 0; }

    var grid = document.querySelector('[data-live="grid"]');
    if (grid) {
      var head = '<tr><th scope="col">Game</th><th scope="col">Result</th>' + d.players.map(function (p) {
        return '<th scope="col" class="pl">' + esc(p.name.replace('Mike Hartley', 'Mike H.')) + '</th>'; }).join('') + '</tr>';
      var body = d.games.map(function (g) {
        var sc = g.score ? ' ' + esc(g.c1) + ' ' + esc(g.score.s1) + ', ' + esc(g.c2) + ' ' + esc(g.score.s2) : '';
        var res = g.win ? esc(g.win === g.c1 ? g.n1.replace(/^#\d+\s*/, '') : g.win === g.c2 ? g.n2.replace(/^#\d+\s*/, '') : g.win) + ' won' + (g.score ? '<small style="color:var(--muted);font-weight:400">' + sc + (g.auto ? ' · from live scores' : '') + '</small>' : '')
          : g.live ? '<strong style="color:#B3261E">Live</strong>' + sc + '<small style="color:var(--muted);font-weight:400">' + esc(g.live) + '</small>'
          : '<span class="dim">To be played</span>';
        var teams = (g.n1 && g.n2) ? esc(g.n1) + ' vs ' + esc(g.n2) : '';
        var cells = d.players.map(function (p) {
          var k = g.picks[p.name];
          if (!k) return '<td class="g n">·</td>';
          var out = isOut(g, k);
          var cls = out ? 'w x' : !g.win ? 'p' : (k === g.win ? 'r' : 'w');
          return '<td class="g ' + cls + '" title="' + esc(teamName(g, k)) + (out ? ': already out, so this pick can\'t win' : '') + '">' + esc(k) + '</td>';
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
        if (!d) return;
        SHEET = { d: d, source: x.source, when: x.when };
        d.games.forEach(function (g) { g.sheetWin = g.win; });
        render(d, x.source, x.when);
        return refresh();
      })
      .catch(function () { /* keep the standings built into the page */ });
  }
  var SHEET = null, timer = null;
  function refresh() {
    return fetchScores().then(function () {
      if (!SHEET) return;
      var d = SHEET.d; d.games.forEach(function (g) { g.win = g.sheetWin; });
      applyScores(d); render(d, SHEET.source, SHEET.when);
      clearTimeout(timer);
      if (d.games.some(function (g) { return g.live; })) timer = setTimeout(refresh, 120000);   // every 2 minutes while games are on
    });
  }
  waitForXLSX(load);
})();
