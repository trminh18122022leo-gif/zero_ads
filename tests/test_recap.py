"""Unit tests for hidden-by-default Monthly/Yearly Recap & New-Year playlist reset."""
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from streamquiet.core import Store
from streamquiet import recap, server


class RecapTests(unittest.TestCase):
    def test_hidden_mid_month_and_revealed_at_month_end_and_year_end(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = Store(Path(tmp))
            try:
                pid = store.profiles()[0]['id']
                # Log listening sessions in June 2026
                recap.log_session(
                    store, pid, 'music', 'https://music.youtube.com/watch?v=aaaaaaaaaaa',
                    'Midnight Piano', 600, creator='Nils Frahm', kind='audio',
                    now=datetime(2026, 6, 10, 20, 15),
                )
                recap.log_session(
                    store, pid, 'youtube', 'https://www.youtube.com/watch?v=bbbbbbbbbbb',
                    'Documentary Film', 1200, creator='Science Channel', kind='video',
                    now=datetime(2026, 6, 11, 21, 0),
                )
                recap.log_session(
                    store, pid, 'soundcloud', 'https://soundcloud.com/lofi/night-rain',
                    'Night Rain', 300, creator='LoFi Lab', kind='audio',
                    now=datetime(2026, 6, 12, 20, 30),
                )

                # Mid-month (June 15): Recap MUST remain hidden!
                st_mid = recap.status(store, pid, now=datetime(2026, 6, 15, 12, 0))
                self.assertFalse(st_mid['visible'])
                self.assertEqual(st_mid['pendingNotices'], [])
                # Monthly playlist for June 2026 is silently built & kept during 2026
                self.assertEqual(len(st_mid['monthlyPlaylists']), 1)
                self.assertEqual(st_mid['monthlyPlaylists'][0]['month'], 6)

                # End of month (June 29): Monthly Recap automatically revealed with notification
                st_end = recap.status(store, pid, now=datetime(2026, 6, 29, 18, 0))
                self.assertTrue(st_end['visible'])
                self.assertEqual(st_end['activeMonthly']['periodKey'], '2026-06')
                self.assertEqual(len(st_end['pendingNotices']), 1)
                self.assertEqual(st_end['pendingNotices'][0]['label'], 'Recap tháng 6/2026')

                # Dismissing notice hides the banner without deleting data
                recap.dismiss(store, pid, 'monthly', '2026-06')
                st_after = recap.status(store, pid, now=datetime(2026, 6, 30, 9, 0))
                self.assertTrue(st_after['visible'])
                self.assertEqual(st_after['pendingNotices'], [])

                # Verify full Recap summary metrics (artists, channels, streak, peak slot, duration ranking)
                rep = recap.summary(store, pid, scope='monthly', year=2026, month=6, now=datetime(2026, 6, 30))
                self.assertEqual(rep['totalSeconds'], 2100)
                self.assertEqual(rep['totalMinutes'], 35)
                self.assertEqual(rep['activeDays'], 3)
                self.assertEqual(rep['longestStreak'], 3)
                self.assertEqual(rep['peakSlot'], 'Tối (17–22h)')
                self.assertEqual(rep['topArtists'][0]['name'], 'Nils Frahm')
                self.assertEqual(rep['topChannels'][0]['name'], 'Science Channel')
                # Playlist ordered strictly by listening duration (1200s > 600s > 300s)
                self.assertEqual([x['title'] for x in rep['playlist']], ['Documentary Film', 'Midnight Piano', 'Night Rain'])

                # Save monthly playlist to Library
                saved = recap.save_playlist_to_library(store, pid, 'monthly', 2026, 6, now=datetime(2026, 6, 30))
                self.assertEqual(saved['saved'], 3)
                self.assertEqual(saved['category'], 'Recap tháng 06/2026')
            finally:
                store.close()

    def test_monthly_playlists_kept_within_year_and_reset_on_new_year(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = Store(Path(tmp))
            try:
                pid = store.profiles()[0]['id']
                # Add sessions in March, August, and December 2026
                for m, vid, title, secs in (
                    (3, 'ccccccccccc', 'Spring Track', 420),
                    (8, 'ddddddddddd', 'Summer Track', 900),
                    (12, 'eeeeeeeeeee', 'Winter Track', 540),
                ):
                    recap.log_session(
                        store, pid, 'music', f'https://music.youtube.com/watch?v={vid}',
                        title, secs, creator=f'Artist {m}', kind='audio',
                        now=datetime(2026, m, 15, 19, 0),
                    )

                # Late December 2026: all 3 monthly playlists of 2026 are retained + Yearly Recap activates
                st_dec = recap.status(store, pid, now=datetime(2026, 12, 29, 20, 0))
                self.assertTrue(st_dec['visible'])
                self.assertEqual([x['month'] for x in st_dec['monthlyPlaylists']], [12, 8, 3])
                self.assertIsNotNone(st_dec['activeYearly'])
                self.assertEqual(st_dec['activeYearly']['year'], 2026)
                scopes = {n['scope'] for n in st_dec['pendingNotices']}
                self.assertEqual(scopes, {'monthly', 'yearly'})

                # New Year (2027-01-03): ALL 2026 monthly playlists are completely wiped/reset!
                # Yearly 2026 playlist & yearly recap remain available!
                st_ny = recap.status(store, pid, now=datetime(2027, 1, 3, 10, 0))
                self.assertEqual(st_ny['monthlyPlaylists'], [])
                self.assertEqual(len(st_ny['yearlyPlaylists']), 1)
                self.assertEqual(st_ny['yearlyPlaylists'][0]['year'], 2026)
                self.assertTrue(st_ny['visible'])
                self.assertEqual(st_ny['activeYearly']['year'], 2026)

                # Confirm monthly playlist rows for 2026 are 0 in SQLite
                cnt = store.db.execute(
                    "SELECT COUNT(*) FROM recap_playlists WHERE profile=? AND scope='monthly' AND year=2026",
                    (pid,),
                ).fetchone()[0]
                self.assertEqual(cnt, 0)

                # Yearly 2026 playlist still holds the duration-ordered top tracks
                yr = recap.summary(store, pid, scope='yearly', year=2026, now=datetime(2027, 1, 3))
                self.assertEqual([x['title'] for x in yr['playlist']], ['Summer Track', 'Winter Track', 'Spring Track'])
            finally:
                store.close()

    def test_privacy_history_toggle_token_scrub_and_clear_history(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = Store(Path(tmp))
            try:
                pid = store.profiles()[0]['id']
                # Local archive URL must strip session token before writing SQLite
                res = recap.log_session(
                    store, pid, 'local', '/archive/media/SECRET_SESSION_TOKEN/1/42',
                    'Debussy - Clair de Lune', 240, kind='audio',
                    now=datetime(2026, 11, 29, 22, 30),
                )
                self.assertTrue(res['recorded'])
                row = store.db.execute('SELECT url, creator FROM listening_sessions WHERE profile=?', (pid,)).fetchone()
                self.assertEqual(row['url'], 'archive://42')
                self.assertEqual(row['creator'], 'Debussy')

                # Disabling history prevents new Recap logging
                store.set('history', '0')
                r_off = recap.log_session(
                    store, pid, 'youtube', 'https://www.youtube.com/watch?v=fffffffffff',
                    'Ignored Video', 300, now=datetime(2026, 11, 29, 23, 0),
                )
                self.assertFalse(r_off['recorded'])

                # Clearing profile history via server.dispatch wipes recap tables too
                server.dispatch(store, 'clear_history', {'profile': pid})
                left = store.db.execute('SELECT COUNT(*) FROM listening_sessions WHERE profile=?', (pid,)).fetchone()[0]
                self.assertEqual(left, 0)
            finally:
                store.close()


if __name__ == '__main__':
    unittest.main()
