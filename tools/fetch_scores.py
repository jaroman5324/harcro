"""Fetch bowl scores from ESPN's public scoreboard and save live/scores.json (run by GitHub Actions)."""
import json, urllib.request, os
BASE = 'https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard'
TRIES = ['?dates=20261210-20270131&seasontype=3&groups=80&limit=300',
         '?dates=20261210-20270131&groups=80&limit=300',
         '?dates=20261210-20270131&limit=300',
         '?dates=2026&seasontype=3&groups=80&limit=300',
         '?seasontype=3&groups=80&limit=300']
def get(q):
    req = urllib.request.Request(BASE + q, headers={'User-Agent': 'Mozilla/5.0 (family bowl pool)'})
    return json.load(urllib.request.urlopen(req, timeout=30))
data = None
for q in TRIES:
    try:
        d = get(q); print('OK', len(d.get('events', [])), q)
        if data is None and d.get('events'): data = d
    except Exception as e:
        print('FAIL', e, q)
if data is None:   # last resort: one day at a time
    import datetime
    day, evs = datetime.date(2026, 12, 12), {}
    while day <= datetime.date(2027, 1, 27):
        try:
            for e in get('?dates=' + day.strftime('%Y%m%d') + '&groups=80&limit=100').get('events', []): evs[e['id']] = e
        except Exception as e:
            print('FAIL day', day, e)
        day += datetime.timedelta(days=1)
    print('by day', len(evs)); data = {'events': list(evs.values())}
events = []
for e in data.get('events', []):
    c = e['competitions'][0]
    st = e['status']['type']
    events.append({
        'date': e.get('date'),
        'status': {'type': {'state': st.get('state'), 'completed': st.get('completed'), 'shortDetail': st.get('shortDetail')}},
        'competitions': [{'competitors': [{
            'team': {k: x['team'].get(k) for k in ('location', 'displayName', 'shortDisplayName', 'name', 'abbreviation')},
            'score': x.get('score'), 'winner': x.get('winner', False)} for x in c['competitors']]}]
    })
events.sort(key=lambda e: (e['date'] or '', e['competitions'][0]['competitors'][0]['team']['displayName'] or ''))
os.makedirs('live', exist_ok=True)
new = json.dumps({'events': events}, indent=1)
old = open('live/scores.json').read() if os.path.exists('live/scores.json') else ''
if new != old:
    open('live/scores.json', 'w').write(new)
    print('updated', len(events), 'games')
else:
    print('no change')
