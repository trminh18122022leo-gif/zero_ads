"""Unit tests for Package C: LRCLIB lyrics, YouTube RSS/oEmbed, audio metadata & FLAC archive."""
import io
import struct
import tempfile
import unittest
from pathlib import Path
from streamquiet.core import Store
from streamquiet import archive, feeds, lyrics, metadata, server


def _make_id3v23(title='Em Cua Ngay Hom Qua', artist='Son Tung M-TP'):
    frames = b''
    for fid, text in ((b'TIT2', title), (b'TPE1', artist)):
        payload = b'\x03' + text.encode('utf-8')
        frames += fid + struct.pack('>I', len(payload)) + b'\x00\x00' + payload
    n = len(frames)
    synch = bytes([(n >> 21) & 0x7F, (n >> 14) & 0x7F, (n >> 7) & 0x7F, n & 0x7F])
    return b'ID3\x03\x00\x00' + synch + frames + b'\xff\xfb\x90\x00' + b'\x00' * 32


def _make_flac(title='Nocturne Op.9 No.2', artist='Chopin'):
    vendor = b'StreamQuietTest'
    comments = [f'TITLE={title}'.encode('utf-8'), f'ARTIST={artist}'.encode('utf-8')]
    body = struct.pack('<I', len(vendor)) + vendor + struct.pack('<I', len(comments))
    for c in comments:
        body += struct.pack('<I', len(c)) + c
    # Last metadata block (0x80) | VORBIS_COMMENT (4)
    header = bytes([0x84, (len(body) >> 16) & 0xFF, (len(body) >> 8) & 0xFF, len(body) & 0xFF])
    return b'fLaC' + header + body + b'\x00' * 16


def _make_m4a(title='Autumn Leaves', artist='Bill Evans'):
    def box(kind, payload):
        return struct.pack('>I4s', 8 + len(payload), kind) + payload

    def tag(kind, text):
        data_atom = box(b'data', b'\x00\x00\x00\x01\x00\x00\x00\x00' + text.encode('utf-8'))
        return box(kind, data_atom)

    ftyp = box(b'ftyp', b'M4A \x00\x00\x00\x00M4A isom')
    ilst = box(b'ilst', tag(b'\xa9nam', title) + tag(b'\xa9ART', artist))
    meta = box(b'meta', b'\x00\x00\x00\x00' + ilst)
    moov = box(b'moov', box(b'udta', meta))
    return ftyp + moov


SAMPLE_RSS = b'''<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015"
      xmlns:media="http://search.yahoo.com/mrss/"
      xmlns="http://www.w3.org/2005/Atom">
  <title>Demo Channel</title>
  <entry>
    <yt:videoId>dQw4w9WgXcQ</yt:videoId>
    <title>Acoustic Session</title>
    <author><name>Demo Channel</name></author>
    <published>2026-01-10T12:00:00+00:00</published>
    <media:group>
      <media:thumbnail url="https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"/>
    </media:group>
  </entry>
</feed>
'''


class PackageCTests(unittest.TestCase):
    def test_lyrics_parse_clean_and_sqlite_cache(self):
        self.assertEqual(lyrics.clean_title('Artist - Song [Official Video].mp3'), 'Artist - Song')
        cues = lyrics.parse_lrc('[00:12.50][01:02.00]Chorus line\n[00:05.10]Intro')
        self.assertEqual(cues, [[5.1, 'Intro'], [12.5, 'Chorus line'], [62.0, 'Chorus line']])

        calls = []

        def fake_fetch(url):
            calls.append(url)
            return [
                {'trackName': 'Song', 'artistName': 'Artist', 'duration': 200, 'plainLyrics': 'Plain only'},
                {'trackName': 'Song', 'artistName': 'Artist', 'duration': 181, 'syncedLyrics': '[00:01.00]Hello world\n[00:05.50]Second line'},
            ]

        with tempfile.TemporaryDirectory() as tmp:
            store = Store(Path(tmp))
            try:
                r1 = lyrics.search(store, 'Artist - Song (Official Audio).flac', duration=180, fetcher=fake_fetch)
                self.assertFalse(r1['cached'])
                self.assertTrue(r1['found'])
                self.assertEqual(len(r1['cues']), 2)
                self.assertEqual(len(calls), 1)

                # Second lookup hits SQLite offline cache without calling fetcher
                r2 = lyrics.search(store, 'Artist - Song.mp3', duration=180, fetcher=lambda _u: (_ for _ in ()).throw(AssertionError('Should use cache')))
                self.assertTrue(r2['cached'])
                self.assertEqual(r2['cues'], r1['cues'])

                # force=True refreshes from fetcher
                r3 = lyrics.search(store, 'Artist - Song', force=True, fetcher=fake_fetch)
                self.assertFalse(r3['cached'])
                self.assertEqual(len(calls), 2)
            finally:
                store.close()

    def test_feeds_rss_and_xxe_rejection(self):
        cid = 'UC' + 'a' * 22
        out = feeds.channel_rss(cid, fetcher=lambda _u: SAMPLE_RSS)
        self.assertEqual(out['channel'], 'Demo Channel')
        self.assertEqual(out['mode'], 'rss')
        self.assertEqual(len(out['items']), 1)
        self.assertEqual(out['items'][0]['id'], 'dQw4w9WgXcQ')
        self.assertEqual(out['items'][0]['url'], 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')

        with self.assertRaises(ValueError):
            feeds.channel_rss('invalid_id')
        with self.assertRaises(ValueError):
            feeds.parse_youtube_rss(b'<!DOCTYPE foo [<!ENTITY xxe "boom">]><feed/>')

    def test_oembed_title(self):
        yt = feeds.oembed_title(
            'https://youtu.be/dQw4w9WgXcQ',
            fetcher=lambda url: {'title': 'Live Concert', 'author_name': 'Stage'} if 'youtube.com/oembed' in url else {},
        )
        self.assertTrue(yt['supported'])
        self.assertEqual(yt['title'], 'Live Concert')
        self.assertEqual(yt['author'], 'Stage')

        sc = feeds.oembed_title(
            'https://soundcloud.com/artist/track-name',
            fetcher=lambda url: {'title': 'Ambient Mix', 'author_name': 'DJ'} if 'soundcloud.com/oembed' in url else {},
        )
        self.assertEqual(sc['service'], 'soundcloud')
        self.assertEqual(sc['title'], 'Ambient Mix')

        nct = feeds.oembed_title('https://www.nhaccuatui.com/bai-hat/test.html')
        self.assertFalse(nct['supported'])
        self.assertEqual(nct['service'], 'nhaccuatui')

        with self.assertRaises(ValueError):
            feeds.oembed_title('https://open.spotify.com/track/12345')

    def test_audio_metadata_and_flac_archive_upload(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            mp3_path = root / 'song.mp3'
            mp3_path.write_bytes(_make_id3v23('Nang Tho', 'Hoang Dung'))
            self.assertEqual(metadata.suggest_title(mp3_path, 'audio/mpeg'), 'Hoang Dung - Nang Tho')

            flac_bytes = _make_flac('Clair de Lune', 'Debussy')
            flac_path = root / 'track.flac'
            flac_path.write_bytes(flac_bytes)
            self.assertEqual(metadata.suggest_title(flac_path, 'audio/flac'), 'Debussy - Clair de Lune')

            m4a_path = root / 'jazz.m4a'
            m4a_path.write_bytes(_make_m4a('Autumn Leaves', 'Bill Evans'))
            self.assertEqual(metadata.suggest_title(m4a_path, 'audio/mp4'), 'Bill Evans - Autumn Leaves')

            store = Store(root / 'data')
            try:
                pid = store.profiles()[0]['id']
                # Upload FLAC with blank title -> auto-populated from FLAC Vorbis Comment
                res = archive.put(store, pid, io.BytesIO(flac_bytes), len(flac_bytes), 'raw01.flac', '', '', 'owned')
                self.assertEqual(res['item']['mime'], 'audio/flac')
                self.assertEqual(res['item']['title'], 'Debussy - Clair de Lune')

                # Reject spoofed FLAC magic bytes
                bad = b'NOT_FLAC_DATA_123456'
                with self.assertRaises(ValueError):
                    archive.put(store, pid, io.BytesIO(bad), len(bad), 'fake.flac', 'Fake', '', 'owned')

                # Verify server.dispatch routes new actions
                with self.assertRaises(ValueError):
                    server.dispatch(store, 'channel_rss', {'profile': pid, 'channel': 'bad'})
            finally:
                store.close()


if __name__ == '__main__':
    unittest.main()
