import gzip, io, re, urllib.request, datetime as dt, xml.etree.ElementTree as ET
RAW = 'https://raw.githubusercontent.com/AzizKamboh/pakistan-iptv/8ca9e552a6dfd6454b3e9dd396fb0ddb8ac6caa6/'
def get(u):
    req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'})
    d = urllib.request.urlopen(req, timeout=90).read()
    return gzip.decompress(d) if d[:2] == b'\x1f\x8b' else d
pl = get(RAW + 'Pakistan.m3u8').decode()
urls = re.search(r'x-tvg-url="([^"]*)"', pl).group(1).split(',')
chans = {}
for l in pl.splitlines():
    if l.startswith('#EXTINF'):
        m = re.search(r'tvg-id="([^"]*)"', l)
        chans.setdefault(l.rsplit(',', 1)[1].strip(), set())
        if m and m.group(1): chans[l.rsplit(',', 1)[1].strip()].add(m.group(1))
now = dt.datetime.now(dt.timezone.utc)
have = {}
for u in urls:
    try:
        root = ET.fromstring(get(u))
    except Exception as e:
        print('SRC', u, 'FAILED', e); continue
    ok = set()
    for p in root.iter('programme'):
        s = p.get('stop') or p.get('start')
        t = dt.datetime.strptime(s[:14], '%Y%m%d%H%M%S')
        z = s[14:].strip() or '+0000'
        off = dt.timedelta(hours=int(z[1:3]), minutes=int(z[3:5])) * (1 if z[0] == '+' else -1)
        if t.replace(tzinfo=dt.timezone.utc) - off > now: ok.add(p.get('channel'))
    have[u] = ok
    print('SRC', u.split('/')[-1], 'channels with current listings:', len(ok))
yes, no = [], []
for n, ids in chans.items():
    src = [u.split('/')[-1] for u, ok in have.items() if ids & ok]
    (yes if src else no).append(f'{n}[{src[0]}]' if src else n)
print('TOTAL', len(chans))
print('YES', len(yes), '; '.join(yes))
print('NO', len(no), '; '.join(no))
norm = lambda s: re.sub(r'hd$', '', re.sub(r'[^a-z0-9]', '', s.lower()))
mine = {norm(n): n for n in chans}
mine.update({norm(i.split('.')[0]): n for n, ids in chans.items() for i in ids})
for u, ok in have.items():
    if u.endswith('epg.xml'): continue
    root = ET.fromstring(get(u))
    tag = u.split('/')[-1]
    names = {c.get('id'): c.findtext('display-name') or '' for c in root.iter('channel')}
    if tag == 'pk.xml.gz':
        print('IDS', tag, '; '.join(f'{i}|{names.get(i, "")}' for i in sorted(ok)))
    hits = []
    for i in ok:
        for k in (norm(names.get(i, '')), norm(i.split('.')[0])):
            if k in mine: hits.append(f'{mine[k]} <= {i}|{names.get(i, "")}'); break
    print('NAMEHIT', tag, '; '.join(sorted(hits)))
