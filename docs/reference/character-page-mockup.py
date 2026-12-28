import json,re
names="captain-coat captain-sailor captain-shirt captain-vest none-coat none-sailor none-shirt none-vest rain-coat rain-sailor rain-shirt rain-vest straw-coat straw-sailor straw-shirt straw-vest top-coat top-sailor top-shirt top-vest i-captain i-coat i-rain i-sailor i-shirt i-straw i-top i-vest".split()
ids="6f74cc76409912b959c77b9f5a690b12 85f3f25ec4d62a960bc026551822d52e ca291182b430748a074b47c23279ee10 91a98c9496dd9d66c19fe96127dd5c7d f9090a89d5b8ecb7669f3a5ce909a2fb f038b5959e4069e9767997fe2ad356b8 cc345c414de3ddd95bba77a4e7c009df 99ef512e357d2f0c529476bd4dffb392 ad4ca0ab124319cd2921642acf3df141 42b29df7a9158aa3923d7092d582206e 39b1e6083308228e8d960ff940fff70b ff289a97f71a9582fed17b01972f5e9a 3d07c81b8a14c92447c4e7e304d0ae15 a916b9fb4c7a751076bdb57aa7f35eb5 de22abf020046d200e47235b556d8e0e 4205d5d656eaa2cde52a13ad4cf24538 20ce884a77e55e67ebe54f78841fdf1a f453a298cb75149b10abf2f12d30e240 c4375b996de9aa984c7e3db424d45e1e 6ddd3469d6a1e75b978a27f325ac1ffd 799b0f8a775ea949a502a0c1ea40670f fbc97af41de1f4f84e9cdf595f02c009 4e177959de7ac29d9944474363bd39f9 cf1b2d2a78515e2aee5183d9d522c883 7ddbb998085a2461e8b56f0ad97d1473 79f46c06abe6c00d197ebba03b2d61cd 87c9e946451fdee38f359717c3caaaeb ba04b3be163b10c81aa439701a89ddda".split()
assert len(names)==len(ids)==28
P,INK,LIVE='#15241f','#f5efdf','#ff7a59'
HEAD=lambda t:f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{t}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@500;600;700&amp;family=Barlow:wght@400;500;600&amp;display=swap">
<style>
body{{margin:0}}
</style>
</helmet>
'''
H="font-family: 'Barlow Semi Condensed', 'Arial Narrow', Arial, sans-serif"
def slot(label,lst):return f'''<div style="display: flex; flex-direction: column; gap: 10px">
<h2 style="margin: 0; {H}; font-size: 22px; font-weight: 700">{label}</h2>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(132px, 1fr)); gap: 10px">
<sc-for list="{{{{ {lst} }}}}" as="it" hint-placeholder-count="5"><button type="button" aria-pressed="{{{{ it.on }}}}" onClick="{{{{ it.pick }}}}" style="cursor: pointer; font: inherit; color: {P}; text-align: left; background: #ffffff; border: 0; border-radius: 10px; padding: 8px 12px 12px; box-shadow: {{{{ it.ring }}}}; display: flex; flex-direction: column; gap: 2px"><span style="display: grid; place-items: center; height: 84px"><sc-if value="{{{{ it.src }}}}" hint-placeholder-val="{{{{ true }}}}"><img src="{{{{ it.src }}}}" alt="" style="width: 92px; height: 92px; object-fit: contain"></sc-if></span><span style="font-weight: 600; font-size: 16px; line-height: 1.2">{{{{ it.name }}}}</span><span style="font-size: 14px; font-weight: 600; color: {{{{ it.color }}}}">{{{{ it.grade }}}}</span><span style="font-size: 14px; line-height: 1.3; color: #41544b">{{{{ it.fx }}}}</span></button></sc-for>
</div>
</div>'''
body=f'''<div style="background: #ffffff; color: {P}; font-family: Barlow, Arial, sans-serif; font-size: 17px; line-height: 1.5">
<header style="background: {P}; color: {INK}; padding: 14px clamp(16px, 4vw, 56px); display: flex; flex-wrap: wrap; gap: 8px 24px; align-items: center; justify-content: space-between"><span style="{H}; font-weight: 700; font-size: 24px">Twitch Plays Life</span><span style="font-size: 16px">Signed in with Twitch as <strong>Jorm</strong></span></header>
<section style="background: #bfe3ee; padding: clamp(20px, 3vw, 40px) clamp(16px, 4vw, 56px) clamp(28px, 4vw, 56px)">
<div style="max-width: 1240px; margin: 0 auto; display: flex; flex-wrap: wrap; gap: 24px 48px; align-items: stretch">
<div style="flex: 1 1 340px; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center">
<div style="position: relative; width: 100%; max-width: 480px"><div style="position: absolute; left: 6%; right: 6%; bottom: 0; height: 15%; border-radius: 50%; background: #86b765"></div><img src="{{{{ look }}}}" alt="{{{{ lookAlt }}}}" style="position: relative; display: block; width: 100%; aspect-ratio: 640 / 820; object-fit: contain"></div>
</div>
<div style="flex: 2 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 20px">
<div><h1 style="margin: 0; {H}; font-weight: 700; font-size: clamp(48px, 7vw, 76px); line-height: 1">Jorm</h1><p style="margin: 6px 0 0; font-size: 19px">Harbor neighborhood, born 19 days ago</p></div>
<div style="background: {P}; color: {INK}; border-radius: 12px; padding: 16px 20px; display: flex; flex-wrap: wrap; gap: 12px 32px; align-items: center"><div style="flex: 1 1 260px"><div style="{H}; font-size: 26px; line-height: 1.2; font-weight: 700">Fishing off the end of the pier</div><div style="color: #c6d6cc">14 fish so far. Awake for 22 more minutes unless you chat.</div></div><span style="background: {LIVE}; color: {P}; font-weight: 600; border-radius: 6px; padding: 6px 12px">On the side camera now</span></div>
{slot('Hat','hats')}
{slot('Top','tops')}
<p role="status" style="margin: 0; font-weight: 600">{{{{ note }}}}</p>
</div>
</div>
</section>
<section style="padding: clamp(28px, 4vw, 56px) clamp(16px, 4vw, 56px)">
<div style="max-width: 1240px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px">
<div style="display: flex; flex-wrap: wrap; gap: 4px 24px; align-items: baseline; justify-content: space-between"><h2 style="margin: 0; {H}; font-size: 38px; line-height: 1.1">Skills</h2><span>Every skill goes up to 1,000</span></div>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px 48px">
<sc-for list="{{{{ skills }}}}" as="s" hint-placeholder-count="12"><div><div style="display: flex; justify-content: space-between; {H}; font-size: 21px; font-weight: 600"><span>{{{{ s.n }}}}</span><span>{{{{ s.v }}}}</span></div><div style="height: 10px; border-radius: 5px; background: #dbe6dc; overflow: hidden"><div style="height: 10px; width: {{{{ s.w }}}}; background: #2f7f9b"></div></div></div></sc-for>
</div>
<p style="margin: 0">Fishing is the best skill. The next point takes about 11 minutes: type <strong>!fish</strong> in chat.</p>
</div>
</section>
<section style="background: #e6efdc; padding: clamp(28px, 4vw, 56px) clamp(16px, 4vw, 56px)">
<div style="max-width: 1240px; margin: 0 auto; display: flex; flex-wrap: wrap; gap: 40px 64px">
<div style="flex: 1 1 320px; min-width: 0"><h2 style="margin: 0 0 16px; {H}; font-size: 38px; line-height: 1.1">Today so far</h2>
<sc-for list="{{{{ diary }}}}" as="d" hint-placeholder-count="6"><div style="display: grid; grid-template-columns: 88px minmax(0, 1fr); gap: 12px; padding: 10px 0; border-top: 1px solid #b5c6a9"><span style="color: #41544b">{{{{ d.t }}}}</span><span>{{{{ d.x }}}}</span></div></sc-for></div>
<div style="flex: 1 1 320px; min-width: 0; display: flex; flex-direction: column; gap: 18px"><h2 style="margin: 0; {H}; font-size: 38px; line-height: 1.1">Who Jorm is becoming</h2>
<sc-for list="{{{{ traits }}}}" as="t" hint-placeholder-count="4"><div><div style="display: flex; justify-content: space-between; font-weight: 600"><span>{{{{ t.a }}}}</span><span>{{{{ t.b }}}}</span></div><div style="position: relative; height: 18px"><div style="position: absolute; left: 0; right: 0; top: 7px; height: 4px; background: #a9bd9b"></div><div style="position: absolute; top: 0; left: {{{{ t.p }}}}; width: 18px; height: 18px; margin-left: -9px; border-radius: 50%; background: {P}"></div></div></div></sc-for>
<p style="margin: 0">Long hours of fishing have made Jorm patient and careful. In the arena, that means hiding until the crowd thins out.</p>
<p style="margin: 0"><strong>Best arena finish:</strong> 9th of 388. <strong>Friends:</strong> Ana. <strong>Rivals:</strong> Pike, over a boat.</p></div>
</div>
</section>
</div>
</x-dc>
'''
js='''class Component extends DCLogic {
constructor(p) { super(p); this.state = { hat: 'rain', top: 'shirt', note: 'Pick something and Jorm changes clothes in the world too.' }; }
renderVals() {
const L = IDS;
const u = k => '/_blob/' + L[k];
const G = { c: ['Common', '#51605a'], u: ['Uncommon', '#2c6b34'], r: ['Rare', '#1f5fa8'], e: ['Epic', '#7a3aa8'] };
const H = [['none', 'No hat', '', 'Just hair'], ['straw', 'Straw hat', 'c', 'Looks only'], ['rain', 'Rain hat', 'u', '+2% fishing experience'], ['captain', "Captain's cap", 'r', '+2% charm experience'], ['top', 'Feathered top hat', 'e', '+3% luck experience']];
const T = [['shirt', 'Work shirt', 'c', 'Looks only'], ['sailor', 'Sailor shirt', 'u', '+1% coins from fish'], ['vest', 'Puffer vest', 'r', '+2% toughness experience'], ['coat', 'Harbor coat', 'e', '+3% charm experience']];
const s = this.state;
const mk = (xs, key) => xs.map(([id, name, g, fx]) => ({ name, fx, grade: g ? G[g][0] : 'Always yours', color: g ? G[g][1] : '#51605a', src: id === 'none' ? '' : u('i-' + id), on: s[key] === id, ring: s[key] === id ? '0 0 0 4px #15241f' : '0 0 0 1px #8fbccb', pick: () => this.setState({ [key]: id, note: id === 'none' ? 'Jorm took the hat off.' : 'Jorm put on the ' + name.toLowerCase() + '.' }) }));
const nm = (xs, id) => xs.find(x => x[0] === id)[1].toLowerCase();
return {
look: u(s.hat + '-' + s.top), lookAlt: 'Jorm holding a fishing rod, wearing: ' + nm(H, s.hat) + ', ' + nm(T, s.top), note: s.note,
hats: mk(H, 'hat'), tops: mk(T, 'top'),
skills: [['Fishing', 250], ['Cooking', 112], ['Charm', 64], ['Luck', 41], ['Stealth', 38], ['Woodcutting', 33], ['Toughness', 27], ['Self-defense', 22], ['Building', 18], ['Weapons', 9], ['Mining', 6], ['Tinkering', 0]].map(([n, v]) => ({ n, v, w: v / 10 + '%' })),
diary: [['12:31', 'Reached Fishing 250.'], ['12:08', 'Argued with Pike about a boat.'], ['11:40', 'Finished 9th of 388 in the arena. Hid in a bush for most of it.'], ['11:15', 'Found a rain hat in a crate on the beach.'], ['10:52', 'Missed the train. Waited. Missed the next one.'], ['10:20', 'Woke up and walked to the pier.']].map(([t, x]) => ({ t, x })),
traits: [['Careful', 'Bold', '22%'], ['Restless', 'Patient', '86%'], ['Ruthless', 'Kind', '61%'], ['Solitary', 'Sociable', '38%']].map(([a, b, p]) => ({ a, b, p }))
};
}
}'''.replace('IDS',json.dumps(dict(zip(names,ids))))
tail=lambda w,h,j:f'''<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
{j}
</script>
</body>
</html>
'''
open('project/Main.dc.html','w').write(HEAD('Character page')+body+tail(1360,1900,js))
open('project/Phone.dc.html','w').write(HEAD('Character page on a phone')+'<div style="width: 390px; overflow: hidden"><dc-import name="Main" hint-size="390px,3820px"></dc-import></div>\n</x-dc>\n'+tail(390,3820,'class Component extends DCLogic {\nrenderVals() { return {}; }\n}'))
json.dump({'v':3,'createdOnFiles':{'v':1,'at':'2026-12-28T17:44:00Z'},'title':'Player character page','launch':{'view':'canvas'},'pages':[],'boards':{'Main.dc.html':{'x':0,'y':0,'w':1360,'h':1900,'title':'Character page','expand':'fill','is_interactive':True},'Phone.dc.html':{'x':1440,'y':0,'w':390,'h':3820,'title':'On a phone','is_interactive':True}},'order':['Main.dc.html','Phone.dc.html'],'notes':{},'designSystems':[]},open('project/canvas.json','w'))
