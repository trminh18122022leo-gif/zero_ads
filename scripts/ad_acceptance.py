#!/usr/bin/env python3
"""Evaluate manually observed playback sessions; never infer ads from request counts.
No account identifiers, tokens, URLs, or cookies are needed in this evidence file.
"""
import argparse
import csv
import json
import math
from collections import defaultdict
from pathlib import Path

FIELDS = ('session_id','provider','account_plan','mode','content_kind','date','region','attempted','completed','pre_ads','mid_ads','post_ads','sponsor_seen','notes')
PROVIDERS = {'youtube','music','spotify','local'}
PLANS = {'free','premium','unknown','not_applicable'}
MODES = {'web','mpv','local','official_sdk','brave_app','brave_reference'}
KINDS = {'short','long','live','track','podcast'}

def wilson_lower(k, n, z=1.96):
    if not n: return None
    p = k/n
    return (p+z*z/(2*n)-z*math.sqrt(p*(1-p)/n+z*z/(4*n*n)))/(1+z*z/n)

def evaluate(rows, min_sessions=100, target=.95):
    if min_sessions<1 or not 0<target<=1: raise ValueError('Invalid threshold')
    groups=defaultdict(list); ids=set()
    for row in rows:
        if set(row)!=set(FIELDS): raise ValueError('Invalid columns')
        sid=row['session_id'].strip()
        if not sid or sid in ids: raise ValueError('Missing/duplicate session ID')
        ids.add(sid)
        for key, allowed in [('provider',PROVIDERS),('account_plan',PLANS),('mode',MODES),('content_kind',KINDS)]:
            if row[key] not in allowed: raise ValueError(f'{sid}: invalid {key}')
        if not row['date'].strip() or not row['region'].strip(): raise ValueError(f'{sid}: missing date/region')
        from datetime import date
        date.fromisoformat(row['date'])
        if row['attempted']!='1' or row['completed'] not in ('0','1'): raise ValueError(f'{sid}: each row must be an attempted session')
        counts=[]
        for key in ('pre_ads','mid_ads','post_ads','sponsor_seen'):
            v=row[key].strip()
            if v=='unknown': counts.append(None)
            elif v.isascii() and v.isdigit(): counts.append(int(v))
            else: raise ValueError(f'{sid}: invalid {key}')
        groups[(row['provider'],row['account_plan'],row['mode'],row['region'])].append((row['completed']=='1',counts,row['content_kind']))
    report=[]
    for (provider,plan,mode,region), sessions in sorted(groups.items()):
        n=len(sessions); completed=sum(s[0] for s in sessions)
        observed=sum(all(v is not None for v in s[1][:3]) for s in sessions)
        clean=sum(done and all(v==0 for v in counts[:3]) for done,counts,_ in sessions)
        clean_sponsor=sum(done and all(v==0 for v in counts) for done,counts,_ in sessions)
        known_ads=sum(sum(v or 0 for v in counts[:3]) for _,counts,_ in sessions)
        lower=wilson_lower(clean,n)
        report.append(dict(provider=provider,account_plan=plan,mode=mode,region=region,attempts=n,completed=completed,fully_observed_platform_ads=observed,clean_completed=clean,clean_including_sponsors=clean_sponsor,known_platform_ad_impressions=known_ads,ad_free_success_rate=clean/n,wilson_95_lower=lower,content_kinds=sorted({s[2] for s in sessions}),gate='PASS_SAMPLE_ONLY' if n>=min_sessions and lower>=target and observed==n else 'NOT_ACCEPTED'))
    return {'target':target,'min_sessions_per_group':min_sessions,'overall':'NO_EVIDENCE' if not report else 'GROUP_RESULTS_ONLY','groups':report,'note':'Finite manual observations only; no guarantee about future playback. Failed or unknown sessions are not clean successes. Never pool Free and Premium, providers, playback modes or regions.'}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('csv_file',type=Path);p.add_argument('--min-sessions',type=int,default=100);p.add_argument('--target',type=float,default=.95);p.add_argument('--output',type=Path);args=p.parse_args()
    with args.csv_file.open(encoding='utf-8-sig',newline='') as f:
        reader=csv.DictReader(f)
        if tuple(reader.fieldnames or ())!=FIELDS: p.error('CSV header differs from template')
        try: result=evaluate(reader,args.min_sessions,args.target)
        except ValueError as e: p.error(str(e))
    output=json.dumps(result,ensure_ascii=False,indent=2)+'\n'
    if args.output: args.output.write_text(output,encoding='utf-8')
    else: print(output,end='')
if __name__=='__main__': main()
