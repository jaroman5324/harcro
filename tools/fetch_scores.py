"""Fetch bowl scores from ESPN's public scoreboard and save live/scores.json (run by GitHub Actions)."""
import json, urllib.request, os
URL = ('https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard'
       '?dates=20261210-20270131&seasontype=3&groups=80&limit=400')
req = urllib.request.Request(URL, headers={'User-Agent': 'Mozilla/5.0 (family bowl pool)'})
data = json.load(urllib.request.urlopen(req, timeout=30))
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
