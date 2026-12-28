import json,os,datetime
B={'day-main':'49716a016cbfc0648a6bb369c9017d07','day-alt':'41b429a9ebfde4ca96e900b1c3441226','dusk-main':'7f29f4401eed83be1af71491aacd15eb','dusk-alt':'f2a025df493c7861d236a2b4ebd30ef8','isle-main':'c150bbe0ae2a4c5a48529e16dbfa3df3','isle-alt':'93193523d21a2ff3f62c92bbb683469d','eve-main':'751fd4da425d83cef49ced7c6dae939d','eve-alt':'bc13823cefeb43bfac17469aa52b7b6d'}
P,INK,MUT,LIVE,LINE='#15241f','#f5efdf','#aec2b7','#ff7a59','#2f463d'
def tag(n,x,y):return f'<div style="position: absolute; left: {x}px; top: {y}px; transform: translate(-50%, -100%); padding: 2px 12px 4px; border-radius: 6px; background: {P}; color: {INK}; font-size: 28px; font-weight: 600; white-space: nowrap">{n}</div>'
def row(n,t,big=False):
    return f'<div style="flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 0 28px; border-top: 2px solid {LINE}"><span style="font-size: {40 if big else 32}px; font-weight: {700 if big else 500}">{n}</span><span style="font-size: {48 if big else 32}px; font-weight: {700 if big else 500}; color: {INK if big else MUT}; font-variant-numeric: tabular-nums; white-space: nowrap">{t}</span></div>'
def hood(rows,lab):
    mx=max(v for _,v,_ in rows);o=''
    for n,v,c in rows:o+=f'<div style="display: grid; grid-template-columns: 116px minmax(0, 1fr) 56px; align-items: center; gap: 12px; font-size: 28px"><span>{n}</span><span style="height: 18px; border-radius: 3px; background: {c}; width: {round(v/mx*100)}%"></span><span style="text-align: right; font-weight: 700">{v}</span></div>'
    return f'<div style="display: flex; flex-direction: column; gap: 10px; padding: 22px 28px; border-top: 2px solid {LINE}"><span style="font-size: 26px; color: {MUT}">{lab}</span>{o}</div>'
HC=('#4fb0d0','#f0a03c','#d58ae0')
def head(t,time,sub,bg=LIVE,fg=P):
    return f'<div style="background: {bg}; color: {fg}; padding: 20px 28px 24px; display: flex; flex-direction: column; gap: 6px"><div style="display: flex; justify-content: space-between; align-items: baseline"><h1 style="margin: 0; font-size: 40px; line-height: 1.1; font-weight: 700">{t}</h1><span style="font-size: 52px; line-height: 1; font-weight: 700; font-variant-numeric: tabular-nums">{time}</span></div><div style="font-size: 32px; line-height: 1.2; font-weight: 600">{sub}</div></div>'
def names(lab,ns):
    return f'<div style="flex: 1; padding: 20px 28px; border-top: 2px solid {LINE}; display: flex; flex-direction: column; gap: 8px"><span style="font-size: 26px; color: {MUT}">{lab}</span>'+''.join(f'<div style="display: flex; justify-content: space-between; font-size: 30px; line-height: 1.2"><span style="font-weight: 700">{a}</span><span style="color: {MUT}">{b}</span></div>' for a,b in ns)+'</div>'
cmd=lambda c:f'<span style="font-weight: 700; color: {INK}">{c}</span>'
join=f'<div style="padding: 22px 28px 24px; background: #dfead9; color: {P}; display: flex; flex-direction: column; gap: 6px"><span style="font-size: 36px; font-weight: 700">New here? Type !birth</span><span style="font-size: 28px; line-height: 1.25">Then try !fish, !mine, !train or !work</span></div>'
def board(f,title,main,alt,altl,place,what,tags,side,tick):
    items=json.dumps([{'n':n,'t':t} for n,t in tick],ensure_ascii=False)
    h=f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@500;600;700&amp;display=swap">
<style>
body{{margin:0}}
a{{color:{INK}}}a:hover{{color:{LIVE}}}
@keyframes run{{from{{transform:translateX(0)}}to{{transform:translateX(-50%)}}}}
.run{{animation:run 50s linear infinite}}
@media (prefers-reduced-motion: reduce){{.run{{animation:none}}}}
</style>
</helmet>
<div style="width: 1920px; height: 1080px; box-sizing: border-box; overflow: hidden; display: grid; grid-template-columns: 1456px 464px; grid-template-rows: 1008px 72px; background: {P}; color: {INK}; font-family: 'Barlow Semi Condensed', 'Arial Narrow', Arial, sans-serif; font-weight: 500">
<div style="position: relative; overflow: hidden">
<img src="/_blob/{B[main]}" alt="{what}" style="display: block; width: 1456px; height: 1008px; object-fit: cover">
{''.join(tag(*t) for t in tags)}
<div style="position: absolute; left: 32px; bottom: 32px; padding: 14px 24px 18px; border-radius: 8px; background: {P}; display: flex; flex-direction: column; gap: 2px"><span style="font-size: 28px; color: {MUT}">{place}</span><span style="font-size: 40px; line-height: 1.15; font-weight: 700">{what}</span></div>
</div>
<div style="display: flex; flex-direction: column; border-left: 4px solid {P}; box-sizing: border-box">
<div style="position: relative; height: 261px; flex: none; overflow: hidden"><img src="/_blob/{B[alt]}" alt="{altl}" style="display: block; width: 460px; height: 261px; object-fit: cover"><div style="position: absolute; left: 0; bottom: 0; padding: 4px 16px 6px 20px; background: {P}; font-size: 28px; font-weight: 600; border-radius: 0 8px 0 0">{altl}</div></div>
{side}
</div>
<div style="grid-column: 1 / 3; display: flex; align-items: center; overflow: hidden; border-top: 4px solid {LINE}; box-sizing: border-box; background: {P}"><div class="run" style="display: flex; flex: none; white-space: nowrap; font-size: 34px">
<sc-for list="{{{{ ticks }}}}" as="k" hint-placeholder-count="12"><span style="padding: 0 32px; border-right: 2px solid #49655a"><span style="font-weight: 700">{{{{ k.n }}}}</span> <span style="color: {MUT}">{{{{ k.t }}}}</span></span></sc-for>
</div></div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1920,"height":1080}}}}'>
class Component extends DCLogic {{
renderVals() {{
const once = {items};
return {{ ticks: once.concat(once) }};
}}
}}
</script>
</body>
</html>
'''
    open(f'project/{f}','w').write(h)
T=[('KikiPlays','found an Epic hat'),('Jorm','reached Fishing 250'),('Tavi','bought a first home'),('Rook, Bea','are now rivals'),('Ana, Pike, Lumo','and 9 more reached Dojo 100'),('Nettle','was born in Harbor'),('Odd_Socks','sold 40 trout'),('Brill','reached Cooking 75')]
board('Main.dc.html','Everyday town life','day-main','day-alt','Pier: Jorm, Ana','Town square','Rook and Bea are arguing again',[('Rook',722,556),('Bea',890,524),('Lumo',1146,520),('Tavi',497,524)],
 head('Tavern brawl','04:00','Coming up next','#24382f',INK)+row('Arena','19 min',True)+row('Fishing derby','34 min')+row('Train robbery','49 min')+row('Festival','1 hr 4')+join,T)
board('ArenaOpen.dc.html','The arena is open','eve-main','eve-alt','Town square: Lumo','The town','The gods are calling for blood',[('Mossy_Dan',722,712),('KikiPlays',962,552),('Bea',1356,543)],
 head('Arena open','02:14','Type !arena to enter')+names('187 entered so far',[('Mossy_Dan','just now'),('KikiPlays','just now'),('Bea','2 sec ago')])+row('Fishing derby','12 min')+row('Train robbery','27 min')+join,[('ARENA','closes in 2:14. Type !arena')]+T[:7])
board('LiftOff.dc.html','Lift-off','dusk-main','dusk-alt','Town square: Lumo','The town','412 people are leaving the ground',[('Mossy_Dan',722,655),('KikiPlays',965,491),('Rook',256,525),('Bea',1337,453)],
 head('Lift-off','412','Entries are closed')+hood([('Harbor',140,HC[0]),('Foundry',139,HC[1]),('Hilltop',133,HC[2])],'Fighters by neighborhood')+row('Fishing derby','10 min')+row('Train robbery','25 min')+join,[('ARENA','entries closed, 412 going up')]+T[1:])
board('ArenaFight.dc.html','Arena fight','isle-main','isle-alt','Hiding: Jorm','Arena island','Mossy_Dan and KikiPlays collide',[('Mossy_Dan',766,486),('KikiPlays',946,482),('Pike',236,528),('Bea',1056,380),('Rook',108,385)],
 head('23 left','0:18','Until the storm closes in')+hood([('Harbor',9,HC[0]),('Foundry',8,HC[1]),('Hilltop',6,HC[2])],'Still standing')+names('Just knocked out',[('Tavi','by Bea'),('Odd_Socks','by the storm'),('Brill','by Pike'),('Nettle','by a bear')])+row('Fishing derby','6 min'),[('Tavi','finished 24th of 412'),('Odd_Socks','finished 25th'),('Brill','finished 26th, a personal best'),('Nettle','finished 27th'),('Bea','has 11 knockouts'),('Ana, Lumo','and 40 more reached Self-defense 50'),('Harbor','leads the weekly trophy by 2 wins')])
fs=[('Main.dc.html','1. Everyday town life'),('ArenaOpen.dc.html','2. Arena opens'),('LiftOff.dc.html','3. Lift-off'),('ArenaFight.dc.html','4. Arena fight')]
boards={f:{'x':(i%2)*2000,'y':(i//2)*1200,'w':1920,'h':1080,'title':t} for i,(f,t) in enumerate(fs)}
json.dump({'v':3,'createdOnFiles':{'v':1,'at':'2026-12-28T17:35:00Z'},'title':'Stream screen layout','launch':{'view':'canvas'},'pages':[],'boards':boards,'order':[f for f,_ in fs],'notes':{},'designSystems':[]},open('project/canvas.json','w'))
