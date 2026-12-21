/* Search every pick, and the head-to-head panel. Data: data/picks.json
   games: [season, n, date, bowl, league, team1, score1, team2, score2, spread, value, status, winSide, {player: [pick, side, result]}]
   side: 1 = team1, 2 = team2, 0 = a team not in this game; result: 1 right, 0 wrong, -1 not graded */
(function () {
  var D, $ = function (id) { return document.getElementById(id); };
  var LINKS = { 'Mike Hartley': 'mike-hartley', 'Mike Hess': 'mike-hess' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function low(s) { return String(s || '').toLowerCase(); }
  function strip(t) { return String(t || '').replace(/^#\d+\s*/, ''); }
  function plink(n) { return '<a href="players.html#' + (LINKS[n] || low(n).replace(/\s+/g, '-')) + '" style="color:inherit">' + esc(n) + '</a>'; }
  var PAGE = 40, shown = PAGE, last = [];

  function teamOf(g, pk) { return pk[1] === 1 ? strip(g[5]) : pk[1] === 2 ? strip(g[7]) : (String(pk[0]).charAt(0) === '(' ? 'A team not in this game' : pk[0]); }

  function parse(q) {
    var o = { text: [], player: $('fp').value, season: $('fs').value, league: $('fl').value, show: $('fw').value, team: '' };
    q = q.trim();
    if (q === '!lone') { o.show = 'lone'; $('fw').value = 'lone'; return o; }
    var words = q;
    // seasons like 1985-86 or 1985
    words = words.replace(/\b(19|20)\d\d(-\d\d)?\b/g, function (m) {
      var hit = Object.keys(D.seasons).filter(function (s) { return s === m || s.slice(0, 4) === m; })[0];
      if (hit) { o.season = hit; return ''; } return m;
    });
    // player names (longest first)
    D.players.slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (p) {
      var re = new RegExp('\\b' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
      if (re.test(words)) { if (!o.player) o.player = p; words = words.replace(re, ''); }
    });
    words = words.replace(/\b(bowl|and|the|vs|picks?)\b/gi, ' ').trim();
    if (words) o.text = [low(words).replace(/\s+/g, ' ')];
    return o;
  }

  function matches(g, o) {
    if (o.season && g[0] !== o.season) return false;
    if (o.league && g[4] !== o.league) return false;
    if (g[11] === 'cancelled' && o.show) return false;
    var pk = g[13], names = Object.keys(pk);
    if (o.player && !pk[o.player]) return false;
    for (var i = 0; i < o.text.length; i++) {
      var t = o.text[i];
      var hay = low(g[3] + ' | ' + g[5] + ' | ' + g[7]);
      if (hay.indexOf(t) < 0) return false;
    }
    if (o.show === 'right' || o.show === 'wrong') {
      var want = o.show === 'right' ? 1 : 0;
      if (o.player) return pk[o.player][2] === want;
      return names.some(function (n) { return pk[n][2] === want; });
    }
    if (o.show === 'lone') {
      var right = names.filter(function (n) { return pk[n][2] === 1; });
      return right.length === 1 && names.length >= 5 && (!o.player || right[0] === o.player);
    }
    if (o.show === 'unanimous') {
      var s0 = null, same = names.length >= 3;
      names.forEach(function (n) { if (s0 === null) s0 = pk[n][1]; else if (pk[n][1] !== s0) same = false; });
      return same;
    }
    return true;
  }

  function result(g) {
    if (g[11] === 'cancelled') return '<span class="dim">Not counted</span>';
    if (g[6] != null && g[8] != null) return esc(strip(g[5])) + ' ' + g[6] + ', ' + esc(strip(g[7])) + ' ' + g[8];
    if (g[12]) return esc(strip(g[12] === 1 ? g[5] : g[7])) + ' won';
    return '<span class="dim">To be played</span>';
  }

  function whoCell(g, o) {
    var pk = g[13], names = Object.keys(pk).sort();
    if (o.player) {
      var p = pk[o.player], chip = p[2] === 1 ? '<span class="chip ok">Right</span>' : p[2] === 0 ? '<span class="chip no">Wrong</span>' : '';
      return esc(o.player) + ' picked <strong>' + esc(teamOf(g, p)) + '</strong> ' + chip;
    }
    var groups = {};
    names.forEach(function (n) { var t = teamOf(g, pk[n]); (groups[t] = groups[t] || { right: pk[n][2], who: [] }).who.push(n); });
    return Object.keys(groups).map(function (t) {
      var gr = groups[t], ok = gr.right === 1;
      return '<div style="margin:0 0 4px"><strong style="color:' + (ok ? 'var(--green)' : 'var(--ink)') + '">' + esc(t) + (ok ? ' ✓' : '') + '</strong>: ' + gr.who.map(esc).join(', ') + '</div>';
    }).join('');
  }

  function summary(list, o, q) {
    if (!list.length) return '<p>No games match that. Try a team name like “Purdue”, a bowl like “Rose”, a player, or a season like “1990-91”.</p>';
    var bits = [list.length + ' game' + (list.length === 1 ? '' : 's')];
    var seasons = {}; list.forEach(function (g) { seasons[g[0]] = 1; });
    bits[0] += ' across ' + Object.keys(seasons).length + ' season' + (Object.keys(seasons).length === 1 ? '' : 's');
    var extra = '';
    if (o.text.length) {
      // how often the family picked the searched team
      var t = o.text[0], picks = 0, right = 0;
      list.forEach(function (g) {
        Object.keys(g[13]).forEach(function (n) {
          if (o.player && n !== o.player) return;
          var p = g[13][n]; if (low(teamOf(g, p)).indexOf(t) >= 0) { picks++; if (p[2] === 1) right++; }
        });
      });
      if (picks) extra = ' ' + (o.player ? esc(o.player) : 'The family') + ' picked ' + esc(q.trim().replace(/^./, function (c) { return c.toUpperCase(); })) + ' ' + picks + ' time' + (picks === 1 ? '' : 's') + ' and was right ' + right + ' (' + Math.round(100 * right / picks) + '%).';
    } else if (o.player) {
      var n = 0, r = 0; list.forEach(function (g) { var p = g[13][o.player]; if (p[2] >= 0) { n++; if (p[2] === 1) r++; } });
      if (n) extra = ' ' + esc(o.player) + ' was right on ' + r + ' of ' + n + ' (' + Math.round(100 * r / n) + '%).';
    }
    return '<p style="margin:6px 0 18px;color:#333A47">' + bits.join('') + '.' + extra + (list.length > shown ? ' Showing the ' + shown + ' most recent.' : '') + '</p>';
  }

  function run(push) {
    var q = $('sq').value, o = parse(q);
    if (!q.trim() && !o.player && !o.season && !o.show && !o.league) {
      $('res').innerHTML = '<p style="color:var(--muted)">Type something above, or tap one of the suggestions.</p>'; return;
    }
    last = D.games.filter(function (g) { return matches(g, o); }).reverse();
    var title = [q.trim() === '!lone' ? 'Lone correct calls' : esc(q.trim()), o.player && q.indexOf(o.player) < 0 ? esc(o.player) : '', o.season && q.indexOf(o.season) < 0 ? o.season : ''].filter(Boolean).join(' · ') || 'Results';
    var rows = last.slice(0, shown).map(function (g) {
      return '<tr><th scope="row" style="white-space:nowrap"><a href="season-' + g[0] + '.html">' + g[0] + '</a></th><td>' + esc(g[3]) + '<div class="dim">' + esc(strip(g[5])) + ' vs ' + esc(strip(g[7])) + (g[10] && g[10] !== 1 ? ' · ' + g[10] + ' pts' : '') + '</div></td><td>' + result(g) + '</td><td>' + whoCell(g, o) + '</td></tr>';
    }).join('');
    var more = last.length > shown ? '<p style="margin:14px 0 0"><button type="button" class="btn-o" id="more" style="background:#fff;cursor:pointer;font:inherit;font-weight:700">Show more</button></p>' : '';
    $('res').innerHTML = '<h2 style="margin:0;font-size:28px">' + title + '</h2>' + summary(last, o, q) +
      (last.length ? '<div class="scroll"><table class="t" style="min-width:680px"><thead><tr><th scope="col" style="width:11%">Season</th><th scope="col" style="width:25%">Game</th><th scope="col" style="width:22%">Result</th><th scope="col">Who picked what</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '') + more;
    var m = $('more'); if (m) m.onclick = function () { shown += PAGE; run(false); };
    if (push) { try { history.replaceState(null, '', '?q=' + encodeURIComponent(q)); } catch (e) {} }
  }

  function h2h() {
    var a = $('ha').value, b = $('hb').value, out = $('h2h');
    if (a === b) { out.innerHTML = '<p style="margin:14px 0 0;color:var(--muted)">Pick two different people.</p>'; return; }
    var aw = 0, bw = 0, split = 0, same = 0, both = 0;
    D.games.forEach(function (g) {
      var pa = g[13][a], pb = g[13][b]; if (!pa || !pb || g[11] === 'cancelled' || D.seasons[g[0]].live) return;
      both++;
      if (pa[1] === pb[1] && pa[1] !== 0) { same++; return; }
      split++; if (pa[2] === 1 && pb[2] === 0) aw++; else if (pb[2] === 1 && pa[2] === 0) bw++;
    });
    var sa = 0, sb = 0, ns = 0, ta = 0, tb = 0;
    Object.keys(D.seasons).forEach(function (s) {
      var t = D.seasons[s].t, c = D.seasons[s].c;
      if (c.indexOf(a) >= 0) ta++; if (c.indexOf(b) >= 0) tb++;
      if (D.seasons[s].live || t[a] == null || t[b] == null) return;
      ns++; if (t[a] > t[b]) sa++; else if (t[b] > t[a]) sb++;
    });
    if (!both) { out.innerHTML = '<p style="margin:14px 0 0;color:var(--muted)">' + esc(a) + ' and ' + esc(b) + ' never played the same season.</p>'; return; }
    var lead = aw === bw ? 'Dead even when they disagree.' : (aw > bw ? esc(a) : esc(b)) + ' wins the arguments.';
    out.innerHTML = '<div class="big2"><div><b>' + aw + '</b><span>' + esc(a) + ' right when they disagreed</span></div><div><b>' + bw + '</b><span>' + esc(b) + ' right when they disagreed</span></div></div>' +
      '<p style="margin:14px 0 0;font-size:15px">' + lead + ' They picked the same team ' + Math.round(100 * same / both) + '% of the time and split on ' + split + ' games. In ' + ns + ' season' + (ns === 1 ? '' : 's') + ' together, ' + esc(a) + ' finished ahead ' + sa + ' time' + (sa === 1 ? '' : 's') + ' and ' + esc(b) + ' ' + sb + '. Titles: ' + esc(a) + ' ' + ta + ', ' + esc(b) + ' ' + tb + '.</p>';
  }

  fetch('data/picks.json').then(function (r) { return r.json(); }).then(function (d) {
    D = d;
    var p = new URLSearchParams(location.search);
    $('sq').value = p.get('q') || 'Clemson';
    $('ha').value = 'Lisa'; $('hb').value = 'Joe';
    $('sf').addEventListener('submit', function (ev) { ev.preventDefault(); shown = PAGE; run(true); });
    ['fs', 'fp', 'fl', 'fw'].forEach(function (id) { $(id).addEventListener('change', function () { shown = PAGE; run(true); }); });
    document.querySelectorAll('[data-try]').forEach(function (b) {
      b.addEventListener('click', function () {
        ['fs', 'fp', 'fl', 'fw'].forEach(function (id) { $(id).value = ''; });
        $('sq').value = b.dataset.try === '!lone' ? '' : b.dataset.try;
        if (b.dataset.try === '!lone') $('fw').value = 'lone';
        shown = PAGE; run(true);
      });
    });
    $('ha').addEventListener('change', h2h); $('hb').addEventListener('change', h2h);
    run(false); h2h();
  }).catch(function () { $('res').innerHTML = '<p>Sorry, the picks didn\'t load. Try refreshing the page.</p>'; });
})();
