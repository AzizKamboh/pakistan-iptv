import gzip, re, urllib.request, datetime as dt, xml.etree.ElementTree as ET
RAW = 'https://raw.githubusercontent.com/AzizKamboh/pakistan-iptv/main/'
def get(u, t=90):
    req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'})
    d = urllib.request.urlopen(req, timeout=t).read()
    return gzip.decompress(d) if d[:2] == b'\x1f\x8b' else d
def when(s):
    t = dt.datetime.strptime(s[:14], '%Y%m%d%H%M%S').replace(tzinfo=dt.timezone.utc)
    z = s[14:].strip() or '+0000'
    return t - dt.timedelta(hours=int(z[1:3]), minutes=int(z[3:5])) * (1 if z[0] == '+' else -1)
now = dt.datetime.now(dt.timezone.utc)
def load(u):
    root = ET.fromstring(get(u))
    names = {c.get('id'): [x.text or '' for x in c.findall('display-name')] for c in root.findall('channel')}
    shows = {}
    for p in root.iter('programme'):
        if when(p.get('stop') or p.get('start')) > now:
            shows.setdefault(p.get('channel'), []).append((p.get('start'), p.findtext('title') or ''))
    return names, shows

pl = get(RAW + 'Pakistan.m3u8').decode()
chans = {}
for l in pl.splitlines():
    if l.startswith('#EXTINF'):
        m = re.search(r'tvg-id="([^"]*)"', l)
        chans.setdefault(l.rsplit(',', 1)[1].strip(), m.group(1) if m else '')
covered = set()
for u in re.search(r'x-tvg-url="([^"]*)"', pl).group(1).split(','):
    try:
        _, shows = load(u)
        covered |= {n for n, i in chans.items() if i in shows}
    except Exception as e:
        print('CUR FAIL', u, e)
missing = [n for n in chans if n not in covered]
print('MISSING', len(missing), '; '.join(missing))

def norm(s):
    s = re.sub(r'^\s*[A-Z]{2}\s*[-:|]\s*', '', s)
    s = re.sub(r'\.[a-z]{2}\d?$', '', s.strip(), flags=re.I)
    s = re.sub(r'[^a-z0-9]', '', s.lower().replace('+', 'plus'))
    return re.sub(r'(fhd|hd|sd)$', '', s)
alias = {
  'A-Plus': ['aplustv', 'aplusentertainment'], 'Al Saudiya': ['saudiatv', 'saudiaone', 'alsaudiyah', 'saudiarabiatv1', 'ksa1'],
  'AVT Khyber': ['khybertv', 'avtkhybertv'], 'Aur Life': ['aurlife', 'aryaurlife'], 'Channel 5': ['channelfive', 'channel5pakistan'],
  'HBO': ['hboasia', 'hbosouthasia', 'hbopakistan', 'hbosignature'], 'In Plus': ['inplus', 'inplustv'],
  'Kay2 TV': ['kay2', 'k2tv', 'kay2tv'], 'KidZone': ['kidzonepakistan', 'kidszone'], 'LTN Family': ['ltn', 'ltnfamily'],
  'Madani Channel': ['madanichannelurdu', 'madanitv'], 'Metro One': ['metro1', 'metro1news', 'metroone'],
  'Saudi Sunnah': ['sunnahtv', 'saudisunnah', 'alsunnah', 'alsunnahalnabawiyah'],
  'Eurosport': ['eurosport1'], 'Sony Sports Ten 1': ['sonyten1', 'sonysportsten1'], 'Sony Sports Ten 2': ['sonyten2', 'sonysportsten2'],
  'Sony Sports Ten 3': ['sonyten3', 'sonysportsten3', 'sonysportsten3hindi', 'sonyten3hindi'], 'Sony Sports Ten 5': ['sonyten5', 'sonysportsten5'],
  'Star Sports 1 Hindi': ['starsportshindi1', 'starsports1hindi'], 'Ten Sports': ['tensports', 'tensportspakistan'],
}
want = {}
for n in missing:
    for k in [n, chans[n]] + alias.get(n, []):
        if norm(k): want.setdefault(norm(k), n)

E = 'https://epgshare01.online/epgshare01/epg_ripper_%s.xml.gz'
I = 'https://iptv-epg.org/files/epg-%s.xml.gz'
F = 'https://www.free-epg.de/api/epg/%s.xml.gz'
O = 'https://www.open-epg.com/files/%s.xml.gz'
sources = [E % x for x in ('PK1', 'IN1', 'IN2', 'IN4', 'UK1', 'SA1', 'SA2', 'AE1', 'SG1', 'MY1')]
sources += [I % x for x in ('pk', 'in', 'gb', 'ae', 'sa', 'sg')]
sources += [F % x for x in ('in', 'gb', 'ae')]
sources += [O % x for x in ('pakistan1', 'pakistan2', 'india1', 'india2', 'india3', 'india4', 'saudiarabia1')]
for u in sources:
    tag = u.replace('https://', '').replace('www.', '').split('/')[0] + '/' + u.split('/')[-1]
    try:
        names, shows = load(u)
    except Exception as e:
        print('SRC', tag, 'FAIL', str(e)[:60]); continue
    print('SRC', tag, 'ok', len(shows))
    for i, p in shows.items():
        for k in [i] + names.get(i, []):
            n = want.get(norm(k))
            if n:
                p.sort()
                print('HIT', f'{n} | {tag} | {i} | {len(p)} | {p[0][1][:30]} / {p[len(p)//2][1][:30]}')
                break
