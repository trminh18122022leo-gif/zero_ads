import unittest
from scripts.ad_acceptance import FIELDS,evaluate,wilson_lower

def row(i=1, **kw):
    return dict(zip(FIELDS,[str(i),'youtube','free','web','long','2026-12-13','VN','1','1','0','0','0','0',''])) | kw
class AcceptanceTests(unittest.TestCase):
    def test_no_evidence(self): self.assertEqual(evaluate([])['overall'],'NO_EVIDENCE')
    def test_failed_and_unknown_not_clean(self):
        g=evaluate([row(),row(2,completed='0'),row(3,mid_ads='unknown'),row(4,pre_ads='1'),row(5,sponsor_seen='1')])['groups'][0]
        self.assertEqual(g['clean_completed'],2);self.assertEqual(g['clean_including_sponsors'],1);self.assertEqual(g['ad_free_success_rate'],.4);self.assertEqual(g['gate'],'NOT_ACCEPTED')
    def test_finite_sample_gate(self):
        g=evaluate([row(i) for i in range(100)])['groups'][0];self.assertEqual(g['gate'],'PASS_SAMPLE_ONLY');self.assertLess(g['wilson_95_lower'],1)
        self.assertEqual(evaluate([row(i) for i in range(100)],target=1)['groups'][0]['gate'],'NOT_ACCEPTED')
    def test_no_pooling(self): self.assertEqual(len(evaluate([row(),row(2,account_plan='premium'),row(3,mode='mpv'),row(4,region='US')])['groups']),4)
    def test_brave_reference_separate_from_app(self):
        groups=evaluate([row(1,mode="brave_app"),row(2,mode="brave_reference")])["groups"]
        self.assertEqual({g["mode"] for g in groups},{"brave_app","brave_reference"})
    def test_bad_rows(self):
        for rows in [[row(),row()],[row(pre_ads='-1')],[row(attempted='0')],[row(date='bad')]]:
            with self.assertRaises(ValueError): evaluate(rows)
    def test_uncertainty(self): self.assertIsNone(wilson_lower(0,0));self.assertGreater(wilson_lower(100,100),.95)
