import json,glob,collections,sys,os
HERE=os.path.dirname(os.path.abspath(__file__))
mode=sys.argv[1] if len(sys.argv)>1 else 'ok'
allr=[]
for f in glob.glob(os.path.join(HERE,f'results-*-{mode}.json')): allr+=json.load(open(f))['results']
print(len(allr),'captures;',sum(1 for x in allr if any('goto' in e for e in x['errors'])),'failed loads')
bad=[x for x in allr if x['over']>0 or x.get('clipped')]
print('\nHORIZONTAL OVERFLOW:',len(bad))
for x in bad: print(' ',x['file'],x['over'],'px',x.get('clipped'))
seen=set(); print('\nCONSOLE / PAGE ERRORS (unique):')
for x in allr:
    for e in x['errors']:
        k=(x['name'],e[:100])
        if k not in seen: seen.add(k); print(' ',x['name'],x['width'],x['theme'],e[:170])
print('\nPAGES WITHOUT h1 or REDIRECTED (1280 dark):')
for x in allr:
    if x['width']==1280 and x['theme']=='dark' and (not x['h1'] or x['finalPath']!=x['path']): print(' ',x['name'],x['path'],'->',x['finalPath'],x['h1'])
agg=collections.defaultdict(lambda: {'pages':set(),'count':0,'sample':None,'impact':None,'summary':None,'themes':set(),'widths':set()})
for x in allr:
    for a in x['axe']:
        g=agg[a['id']]; g['pages'].add(x['name']); g['count']+=a['count']; g['sample']=g['sample'] or a['sample']; g['impact']=a['impact']; g['summary']=g['summary'] or a['summary']; g['themes'].add(x['theme']); g['widths'].add(x['width'])
print('\nAXE (WCAG A/AA) violations by rule:')
for k,g in sorted(agg.items(), key=lambda kv:-len(kv[1]['pages'])): print(f" {k} [{g['impact']}] pages={sorted(g['pages'])[:8]}{'...' if len(g['pages'])>8 else ''} ({len(g['pages'])}) nodes={g['count']} themes={sorted(g['themes'])}\n     e.g. {g['sample']} :: {g['summary'][:200]}")
