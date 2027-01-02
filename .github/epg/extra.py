"""Adds listings from public XMLTV guides to epg.xml for channels Shoq TV does not cover."""
import gzip, re, urllib.request, datetime as dt, xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
INDIA = 'https://www.free-epg.de/api/epg/in.xml.gz'
SINGAPORE = 'https://iptv-epg.org/files/epg-sg.xml.gz'
ASTRO = 'https://raw.githubusercontent.com/AqFad2811/epg/main/astro.xml'

# source -> {channel name in Pakistan.m3u8: channel id in that source}
SOURCES = {
    INDIA: {
        'Star Sports 1': 'StarSports1.in',
        'Star Sports 2': 'StarSports2.in',
        'Star Sports 1 Hindi': 'StarSports1Hindi.in',
        'Sony Sports Ten 1': 'SonySportsTEN1.in',
        'Sony Sports Ten 2': 'SonySportsTEN2.in',
        'Sony Sports Ten 3': 'SonySportsTEN3.in',
        'Sony Sports Ten 5': 'SONYSPORTSTEN5.in',
        'Eurosport': 'Eurosport.in',
    },
    SINGAPORE: {'HBO': 'HBO.sg'},
    ASTRO: {'AXN': 'AXN', 'CNN': 'CNN', 'BBC News': 'BBCNews'},
}

# channel name in Pakistan.m3u8 -> names it may have in any source (matched without spaces, case or "HD")
BY_NAME = {
    'A1 Entertainment': ['A1 Entertainment', 'A1 TV'], 'Animal Planet': ['Animal Planet'],
    'BBC Brit': ['BBC Brit'], 'BBC Earth': ['BBC Earth'], 'BBC First': ['BBC First'],
    'Cartoon Network': ['Cartoon Network'], 'CBeebies': ['CBeebies'],
    'Discovery Science': ['Discovery Science'], 'Discovery Turbo': ['Discovery Turbo'],
    'DW': ['DW English'], 'Investigation Discovery': ['Investigation Discovery'],
    'MiniMax': ['MiniMax'], 'PNN': ['PNN'], 'SAB': ['Sony SAB', 'SAB'],
    'Saudi Quran': ['Al Quran Al Kareem', 'Al Quran Al Kareem TV', 'Saudi Quran'],
    'SET': ['SET', 'Sony Entertainment Television'], 'Travel Channel': ['Travel Channel'],
}

def key(text):
    return re.sub(r'[^a-z0-9]', '', re.sub(r'\bhd\b', '', text.lower()))

def find(source, names):
    wanted = [key(n) for n in names]
    for channel in source.findall('channel'):
        labels = [e.text or '' for e in channel.findall('display-name')]
        labels.append(re.sub(r'\.[a-z]{2}$', '', channel.get('id', '')))
        if any(key(label) in wanted for label in labels):
            return channel.get('id')

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    data = urllib.request.urlopen(req, timeout=90).read()
    return gzip.decompress(data) if data[:2] == b'\x1f\x8b' else data

def when(value):
    stamp = dt.datetime.strptime(value[:14], '%Y%m%d%H%M%S').replace(tzinfo=dt.timezone.utc)
    zone = value[14:].strip() or '+0000'
    offset = dt.timedelta(hours=int(zone[1:3]), minutes=int(zone[3:5]))
    return stamp - offset if zone[0] == '+' else stamp + offset

def playlist_ids():
    ids = {}
    for line in (ROOT / 'Pakistan.m3u8').read_text(encoding='utf-8').splitlines():
        found = re.search(r'tvg-id="([^"]+)"', line)
        if line.startswith('#EXTINF') and found:
            ids[line.rsplit(',', 1)[1].strip()] = found.group(1)
    return ids

def main():
    ids = playlist_ids()
    path = ROOT / 'epg.xml'
    guide = ET.parse(path).getroot()
    now = dt.datetime.now(dt.timezone.utc)
    done = set()
    for url, wanted in SOURCES.items():
        try:
            source = ET.fromstring(get(url))
        except Exception as error:
            print(f'Skipped {url}: {error}')
            continue
        pairs = dict(wanted)
        for name, names in BY_NAME.items():
            source_id = find(source, names)
            if name not in done and source_id:
                pairs[name] = source_id
        for name, source_id in pairs.items():
            target = ids.get(name)
            if not target:
                continue
            shows = [p for p in source.iter('programme')
                     if p.get('channel') == source_id and p.get('stop')
                     and when(p.get('stop')) > now - dt.timedelta(hours=6)
                     and when(p.get('start')) < now + dt.timedelta(hours=48)]
            if not shows:
                print(f'{name}: no current listings')
                continue
            for old in [e for e in guide if target in (e.get('id'), e.get('channel'))]:
                guide.remove(old)
            channel = ET.Element('channel', id=target)
            ET.SubElement(channel, 'display-name').text = name
            done.add(name)
            guide.insert(len(guide.findall('channel')), channel)
            for show in shows:
                show.set('channel', target)
                guide.append(show)
            print(f'{name}: {len(shows)} programmes')
    print('No guide found for:', ', '.join(n for n in BY_NAME if n not in done))
    ET.ElementTree(guide).write(path, encoding='UTF-8', xml_declaration=True)

if __name__ == '__main__':
    main()
