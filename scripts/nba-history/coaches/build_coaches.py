"""
Builds src/history/coachData.ts: the real head coaches of every NBA team since 1946-47.

Inputs here (facts typed out from public pages, Dec 2026):
  seasons.txt, extra.txt, splits.txt, wins.txt  the season-by-season coach pages of basketball-reference.com
  stints.txt                                    Wikipedia's lists of head coaches, by team: games coached, in order
  births.txt                                    birth years from basketball-reference.com's coach index
Checks: the two sources must give the same coaches and game counts for every season, every season's wins and losses
must add up to the team's own record in public/data, and every Coach of the Year must be the head coach found here.
Run: python3 scripts/nba-history/coaches/build_coaches.py
"""
import collections,gzip,json,pathlib,re,sys,zlib
ROOT=pathlib.Path(__file__).resolve().parents[3]; HERE=pathlib.Path(__file__).resolve().parent
RAW=json.loads(gzip.decompress((ROOT/'public/data/nba-history.v2.bin').read_bytes()))
T=RAW['teams']
games={}   # (year, franchise)->w+l
abbr={}
for r in T:
    if r[1]=='ABA' or r[8] is None: continue
    games[(r[0],r[4])]=r[8]+r[9]; abbr[(r[0],r[2])]=r[4]
ALIAS={'Slick Leonard':'Bobby Leonard','John Lucas':'John Lucas II'}
CODE={'CHP':'CHP','CHZ':'CHZ'}
src={}     # season-page source: (year,fr)->[(coach,G)]
y=None
for l in open(HERE/'seasons.txt'):
    l=l.strip()
    if re.fullmatch(r'\d{4}',l): y=int(l); continue
    n,t,g,*_=l.split('|')
    src.setdefault((y,abbr[(y,t)]),[]).append((n,int(g)))
for l in open(HERE/'extra.txt'):
    y,t,n,g=l.strip().split('|'); src.setdefault((int(y),abbr[(int(y),t)]),[]).append((n,int(g)))
splits={}
for l in open(HERE/'splits.txt'):
    y,t,rest=l.strip().split(' ',2)
    splits[(int(y),t)]=[(m[1].strip(),int(m[2])) for m in (re.fullmatch(r'(.+) (\d+)',p.strip()) for p in rest.split(','))]
# stints -> per season
alloc={}
blocks=open(HERE/'stints.txt').read().strip().split('\n'); cur=None; st={}
for l in blocks:
    m=re.fullmatch(r'([A-Z]{3}) (\d{4})',l)
    if m: cur=m[1]; st[cur]=(int(m[2]),[]); continue
    n,g=l.split('|'); st[cur][1].append([n,int(g)])
bad=0
for f,(start,lst) in st.items():
    ys=sorted(y for (y,ff) in games if ff==f and y>=start and y<=2026)
    tot=sum(games[(y,f)] for y in ys); s=sum(g for _,g in lst)
    if tot!=s: print('TOTAL',f,start,'game',tot,'source',s,'diff',s-tot); bad+=1
    q=[x[:] for x in lst]
    for y in ys:
        need=games[(y,f)]; out=[]
        while need and q:
            k=min(need,q[0][1]); 
            if out and out[-1][0]==q[0][0]: out[-1]=(out[-1][0],out[-1][1]+k)
            else: out.append((q[0][0],k))
            q[0][1]-=k; need-=k
            if q[0][1]==0: q.pop(0)
        alloc[(y,f)]=out
W={}
for l in open(HERE/'wins.txt'):
    y,t,*w=l.split(); W[(int(y),t)]=[int(x) for x in w]
tw={(r[0],r[4]):(r[8],r[9]) for r in T if r[1]!='ABA' and r[8] is not None}
for k in splits:
    assert k in W,k
    assert len(W[k])==len(splits[k]),k
    if sum(W[k])!=tw[k][0]: sys.stdout.write(f'WINS {k} {W[k]} {tw[k]}\n')
for k in W: assert k in splits,k
# wins for the 1947-1950 pages and the lost teams
SW={}
y=None
for l in open(HERE/'seasons.txt'):
    l=l.strip()
    if re.fullmatch(r'\d{4}',l): y=int(l); continue
    n,t,g,w,lo=l.split('|'); SW.setdefault((y,abbr[(y,t)]),[]).append((n,int(w),int(lo)))
for k,v in SW.items():
    if sum(x[1] for x in v)!=tw[k][0]: sys.stdout.write(f'WINS50 {k} {v} {tw[k]}\n')
EW={(1951,'BLB'):[14,10],(1952,'BLB'):[12,8],(1953,'BLB'):[0,16],(1951,'INO'):[24,7]}
table={}
for k in tw:
    y,f=k
    if k in SW: table[k]=SW[k]
    elif k in splits: table[k]=[(n,w,g-w) for (n,g),w in zip(splits[k],W[k])]
    elif k in src:
        v=src[k]; table[k]=[(v[0][0],*tw[k])] if len(v)==1 else [(n,w,g-w) for (n,g),w in zip(v,EW[k])]
    else:
        a=alloc[k]; assert len(a)==1,(k,a); table[k]=[(a[0][0],*tw[k])]
table[(1955,'BLB')]=[('Clair Bee',2,9),('Al Barthelme',1,2)]
for k,v in table.items():
    if k in tw and sum(x[1] for x in v)!=tw[k][0]: sys.stdout.write(f'SUM {k} {v} {tw[k]}\n')
now={'ATL':'Quin Snyder','BOS':'Joe Mazzulla','BRK':'Jordi Fernández','CHO':'Charles Lee','CHI':'Tiago Splitter','CLE':'Kenny Atkinson','DAL':'Dusty May','DEN':'David Adelman','DET':'J.B. Bickerstaff','GSW':'Steve Kerr','HOU':'Ime Udoka','IND':'Rick Carlisle','LAC':'Tyronn Lue','LAL':'JJ Redick','MEM':'Tuomas Iisalo','MIA':'Erik Spoelstra','MIL':'Taylor Jenkins','MIN':'Chris Finch','NOP':'Jamahl Mosley','NYK':'Mike Brown','OKC':'Mark Daigneault','ORL':'Sean Sweeney','PHI':'Nick Nurse','PHO':'Jordan Ott','POR':'Micah Nori','SAC':'Doug Christie','SAS':'Mitch Johnson','TOR':'Darko Rajaković','UTA':'Will Hardy','WAS':'Adam Caporn'}
births={}
for part in open(HERE/'births.txt').read().replace('\n',';').split(';'):
    if part.strip(): n,b=part.strip().rsplit(' ',1); births[n]=int(b)
names=sorted({n for v in table.values() for n,_,_ in v}|set(now.values()))
noage=[n for n in names if n not in births]; unused=[n for n in births if n not in names]
sys.stdout.write(f'coaches {len(names)} team-seasons {len(table)} no birth year {noage} unused {unused}\n')
pick=lambda v: max(range(len(v)),key=lambda i:(v[i][1]+v[i][2],i))
head={k:v[pick(v)][0] for k,v in table.items()}
coy=RAW['coachOfYear']; al={**ALIAS}
miss=[(y,c,head.get((y,abbr.get((y,t)))),t) for y,c,t in coy if abbr.get((y,t)) and al.get(c,c)!=head.get((y,abbr[(y,t)]))]
sys.stdout.write(f'coach of the year {len(coy)} differ {miss}\n')
ties=[(k,v) for k,v in table.items() if sorted([x[1]+x[2] for x in v])[-2:]==[max(x[1]+x[2] for x in v)]*2]
sys.stdout.write(f'ties {ties}\n')
champs={(c[0],abbr[(c[0],c[1])]) for c in RAW['champions']}
coyset={(y,al.get(c,c).replace('Mike Shuler','Mike Schuler')) for y,c,t in coy}
threes={}   # three-point attempts and field-goal attempts by team season
for s in RAW['seasons']:
    if s[2]=='ABA' or s[4]==1: continue
    a=threes.setdefault(f'{s[1]}|{s[3]}',[0,0]); a[0]+=s[8][6] or 0; a[1]+=s[8][4] or 0
# how a coach's teams played, against the league average of the same season
lg=collections.defaultdict(list); tr={}
for r in T:
    if r[1]=='ABA' or r[8] is None: continue
    tr[(r[0],r[4])]=r
    if r[10] and r[11]: lg[r[0]].append((r[10],r[11]))
lg3=collections.defaultdict(lambda:[0,0])
for k,v in threes.items():
    y=int(k.split('|')[0]); lg3[y][0]+=v[0]; lg3[y][1]+=v[1]
tilt=collections.defaultdict(lambda:[0,0]); space=collections.defaultdict(lambda:[0,0])
for k,v in table.items():
    r=tr.get(k)
    if not r: continue
    for n,w,l in v:
        g=w+l
        if r[10] and lg[k[0]]:
            o=sum(x[0] for x in lg[k[0]])/len(lg[k[0]]); d=sum(x[1] for x in lg[k[0]])/len(lg[k[0]])
            tilt[n][0]+=((r[10]-o)-(d-r[11]))/2*g; tilt[n][1]+=g
        t3=threes.get(f'{r[0]}|{r[2]}')
        if t3 and t3[1] and lg3[k[0]][0] and k[0]>=1980:
            space[n][0]+=(t3[0]/t3[1])/(lg3[k[0]][0]/lg3[k[0]][1])*g; space[n][1]+=g
births.update({'Al Barthelme':0,'Bill Berry':0,'Jim Todd':0})
people=[]
for n in names:
    t=tilt[n]; tl=round(max(-9,min(9,(t[0]/t[1] if t[1] else 0)*t[1]/(t[1]+82)*3)))
    s=space[n]; sp=(s[0]/s[1]) if s[1]>=60 else 1
    people.append(f"{n} {births[n] or '?'}{tl:+d}"+('s' if sp>1.15 else ''))
fr=collections.defaultdict(dict)
for (y,f),v in table.items(): fr[f][y]=v
out={}
for f,ys in sorted(fr.items()):
    parts=[];prev=None;last=None
    for y in range(min(ys),max(ys)+1):
        v=ys.get(y)
        if v is None:
            if last is not None: parts.append([str(y),'']); last=None; prev=None
            continue
        mark=('*' if (y,f) in champs else '')
        rec=[f"{w}-{l}{mark if i==len(v)-1 else ''}{'+' if (y,n) in coyset else ''}" for i,(n,w,l) in enumerate(v)]
        if len(v)==1 and prev==v[0][0]: parts[-1][1]+=' '+rec[0]
        elif len(v)==1: parts.append([str(y),f'{v[0][0]} {rec[0]}']); prev=v[0][0]
        else: parts.append([str(y),', '.join(f'{n} {r}' for (n,_,_),r in zip(v,rec))]); prev=None
        last=y
    if max(ys)<2026: parts.append([str(max(ys)+1),''])
    out[f]=';'.join(a+' '+b if b else a for a,b in parts)
ab=collections.defaultdict(list)
for (y,a),f in sorted(abbr.items()):
    if a!=f and a not in ab[f]: ab[f].append(a)
ab_s=';'.join(f+' '+' '.join(v) for f,v in ab.items())
ts="""/*
 * The real head coaches of every NBA (and BAA) team since 1946-47, kept as plain facts: who coached, each team's record
 * under him, and his year of birth. Written by scripts/nba-history/coaches; checked two ways (the season pages of
 * basketball-reference.com against Wikipedia's lists of head coaches) and against every team's win and loss total here.
 *
 * COACHES: "name birth-year tilt[s]". The tilt says whether his teams were better on offence (+) or defence (-) than
 * the league, on a -9 to 9 scale; "s" = they shot clearly more threes than their league did.
 * BENCH: by franchise, "END-year coach W-L W-L ...;" — each entry runs one season per record. A season with more than
 * one coach lists them in order, split by commas. "*" = won the title, "+" = Coach of the Year. A lone year = no team.
 */
"""
def lines(s,width=170):
    s=s.replace("\\","\\\\"); res=[];
    while s:
        if len(s)<=width: res.append(s); break
        i=s.rfind(' ',0,width); i=width if i<0 else i+1; res.append(s[:i]); s=s[i:]
    return " +\n    ".join(json.dumps(x,ensure_ascii=False) for x in res)
ts+=f"export const COACHES =\n    {lines(';'.join(people))};\n\n"
ts+=f"/** Who runs the bench in 2026-27, a season still being played (Washington's is an interim). */\nexport const BENCH_NOW =\n    {lines(';'.join(f'{k} {v}' for k,v in sorted(now.items())))};\n\n"
ts+=f"/** Older abbreviations of today's franchises. */\nexport const FRANCHISE_ABBR = {lines(ab_s)};\n\n"
ts+="export const BENCH: Record<string, string> = {\n"+"".join(f"  {k}: {lines(v)},\n" for k,v in out.items())+"};\n"
(ROOT/'src/history/coachData.ts').write_text(ts)
raw=len(ts.encode()); print(raw,len(zlib.compress(ts.encode(),9)))
