import '@fontsource/lilita-one/latin-400.css'
import '@fontsource/nunito/latin-900.css'
import './style.css'
import {createIcons,Star,Timer,Heart,CircleHelp,Pause,UsersRound,Plus,Plane,PlaneLanding,RotateCw,CornerUpRight,Volume2,VolumeX,Fuel,PlaneTakeoff} from 'lucide'
import {render} from './scene.js'
import {types,busy,services} from './game.js'
const icons={Star,Timer,Heart,CircleHelp,Pause,UsersRound,Plus,Plane,PlaneLanding,RotateCw,CornerUpRight,Volume2,VolumeX,Fuel,PlaneTakeoff}
const $=id=>document.getElementById(id)
const icon=n=>'<i data-lucide="'+n+'"></i>'
$('hearts').innerHTML=icon('heart').repeat(3)
$('sound').innerHTML=icon('volume-2')
createIcons({icons})
let state,selected,me,crew=[],message='',until=0
const tags=new Map()
let code=location.hash.slice(1).toUpperCase()
const send=(action,id=selected,to)=>ws?.readyState===1&&ws.send(JSON.stringify({action,id,to}))
let ws
function connect(room){
code=room
ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/play?'+code)
ws.onclose=e=>show('lost','<h2>'+(e.code===4001?'Crew is full':e.code===4004?'Room not found':'Tower disconnected')+'</h2><button id="retry">Reconnect</button><button id="new">Back to lobby</button>',false)
ws.onmessage=e=>{
 const data=JSON.parse(e.data)
 if(data.id){
 me=data.id;code=data.code
 history.replaceState(null,'','#'+code)
 if(panel==='lobby')closePanel()
 $('team').title='Room '+code+' · Invite friends'
 }
 if(data.focus){selected=data.focus;toast('Your flight • '+selected)}
 if(data.error)toast(data.error)
 if(!data.game)return
 state=data.game;crew=data.crew
 if(!state.planes.some(p=>p.id===selected)){selected=state.planes[0]?.id;if(selected)send("select")}
 update()
}
}
function toast(text){message=text;until=performance.now()+2200}
function update(){
 const s=state,p=s.planes.find(a=>a.id===selected)
 $('points').textContent=s.score
 $('time').textContent=new Date(Math.ceil(s.time)*1000).toISOString().slice(14,19)
 Array.from($('hearts').children).forEach((el,i)=>el.style.opacity=i<s.lives?1:.2)
 $('count').textContent=crew.length+'/5'
 $('name').textContent=p?.id||'Tower'
 $('type').textContent=p?types[p.kind][0]+' · '+p.state:'Standing by'
 $('portrait').style.background=p?types[p.kind][1]:''
 const active=p&&['Inbound','Holding'].includes(p.state),launch=p?.state==='At gate'
 const job=launch&&services[p.step]
 $('clear').querySelector('span').textContent=job?(p.remaining?Math.ceil(p.remaining)+'s':job):launch?'Launch':'Land'
 $('clear').disabled=(!active&&!launch)||!!p?.remaining
 $('hold').disabled=!active||p.state==='Holding'
 $('divert').disabled=!active
 for(const [id,el] of tags)if(!s.planes.some(a=>a.id===id)){el.remove();tags.delete(id)}
 for(const a of s.planes){
 let el=tags.get(a.id)
 if(!el){
 el=document.createElement('button');el.className='tag'
 el.innerHTML='<div><em></em>'+a.id+'<small></small><span><b></b></span></div>'
 el.style.setProperty('--color',types[a.kind][1])
 el.onclick=()=>select(a.id)
 $('flights').append(el);tags.set(a.id,el)
 }
 el.classList.toggle('selected',a.id===selected)
 const bar=el.querySelector('b'),f=a.fuel/types[a.kind][2]
 bar.style.width=f*100+'%';bar.style.background=f<.25?'#ff5348':f<.55?'#ffc22b':'#61ed86'
 if(a.remaining){bar.style.width=(1-a.remaining/3)*100+'%';bar.style.background='#ffc22b'}
 el.querySelector('span').hidden=!a.remaining&&!['Inbound','Holding'].includes(a.state)
 const status=a.state==='At gate'?(services[a.step]||'Ready'):a.state
 el.querySelector('small').textContent=(a.owner?' P'+a.owner:'')+(status==='Inbound'?'':' '+status)
 }
 modalUpdate()
}
function select(id){selected=id;send('select');update()}
function frame(t){
 if(!state)render([],null,t/1000,()=>{})
 if(state){
 const s=state
 $('toast').textContent=t<until?message:s.ttl>0?s.notice:s.wake>0?'Wake turbulence • '+Math.ceil(s.wake)+'s':busy(s)?'Runway busy • '+busy(s).id:s.time<=195&&!s.deal?'Board vote in '+Math.ceil(s.time-180)+'s':''
 render(s.planes,selected,t/1000,(p,x,y,r)=>{
 const el=tags.get(p.id)
 el.style.transform='translate('+x+'px,'+y+'px)'
 el.style.setProperty('--r',r+'px')
 })
 }
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

const dialog=document.querySelector('dialog')
let panel='',last='',audio,muted=false
function beep(freq=560){
 if(muted)return
 audio??=new AudioContext()
 const osc=audio.createOscillator(),gain=audio.createGain()
 osc.frequency.value=freq;osc.type='sine'
 gain.gain.setValueAtTime(.09,audio.currentTime)
 gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.22)
 osc.connect(gain).connect(audio.destination);osc.start();osc.stop(audio.currentTime+.23)
}
function show(name,html,closable=true){
 panel=name
 dialog.innerHTML=(closable?'<button id="close" aria-label="Close">×</button>':'')+html
 if(!dialog.open)dialog.showModal()
 if(closable)$('close').onclick=closePanel
}
function closePanel(){panel='';dialog.close()}
dialog.oncancel=e=>{
 e.preventDefault()
 if(['help','crew','ready'].includes(panel))closePanel()
 else if(panel==='paused')send('pause')
}
function crewPanel(){
 show('crew','<h2>Flight crew · '+crew.length+'/5</h2><p>Invite controllers using this room code or link.</p><h3>'+code+'</h3><button id="copy">Copy invite link</button><p id="roster"></p><form><input maxlength="6" placeholder="Room code" aria-label="Room code" required pattern="[a-zA-Z0-9]{6}"><button>Join room</button></form>')
 $('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(location.href);$('copy').textContent='Link copied!'}
 catch{const link=document.createElement('input');link.readOnly=true;link.value=location.href;$('copy').replaceWith(link);link.select()}
 }
 dialog.querySelector('form').onsubmit=e=>{
 e.preventDefault();location.hash=e.target.querySelector('input').value.toUpperCase();location.reload()
 }
 const leave=document.createElement('button')
 leave.textContent='Leave room'
 leave.id='new'
 dialog.append(leave)
 roster()
}
function roster(){
 const out=$('roster')
 if(!out)return
 const html=crew.map(c=>'<span>P'+c.id+(c.id===me?' (you)':'')+' · '+(c.selected||'Standby')+(c.id!==me&&selected?' <button data-pass="'+c.id+'">Pass '+selected+'</button>':'')+'</span>').join('')
 if(out.innerHTML!==html)out.innerHTML=html
 out.onclick=e=>{
 if(e.target.dataset.pass){send('pass',selected,Number(e.target.dataset.pass));closePanel()}
 }
}
function modalUpdate(){
 const {phase,score,lives}=state
 if(panel==='crew')roster()
 if(phase!==last){
 last=phase
 if(phase==='paused'){
 show(phase,'<h2>Shift paused</h2><p>The whole crew is on break.</p><button id="resume">Resume</button>',false)
 $('resume').onclick=()=>send('pause')
 }else if(phase==='vote'){
 show(phase,'<h2>Airport board vote</h2><p>Pick a sponsor. Everyone votes. Ties go to Budget.</p><button id="cargo">MegaCargo</button><p>Heavy jets pay 200 points but leave 6 seconds of wake.</p><button id="budget">Budget Blitz</button><p>Get 300 points now. Every second arrival flies on a shoestring fuel budget.</p><strong id="votes"></strong>',false)
 for(const d of ['cargo','budget'])$(d).onclick=()=>send('vote',selected,d)
 }else if(phase==='over'){
 show(phase,'<h2>'+(lives>0?'Shift complete!':'Tower grounded!')+'</h2><h3>'+score+' points</h3><button id="reset">New shift</button>',false)
 $('reset').onclick=()=>send('reset')
 }else if(['vote','paused','over','ready'].includes(panel))closePanel()
 }
 if(phase==='vote')$('votes').textContent=Math.ceil(state.voteTime)+'s · '+crew.map(c=>'P'+c.id+' · '+(c.vote||'deciding')).join('   ')
}
$('team').onclick=crewPanel
$('help').onclick=()=>show('help','<h2>Welcome to the tower!</h2><p>Click a plane or its tag, or use ← and → to cycle flights. Scroll to zoom, drag to pan and double-click the map to reset your view. Your first command starts a four-minute shift.</p><p><b>1 · Land</b> one flight at a time for 100 points. At the gate, press 1 for each step — Bags, Fuel, Tug, then Launch for 75. Each vehicle serves one gate at a time. Keep one of three gates free.</p><p><b>2 · Hold</b> to circle higher and save fuel. The bar above each flight shows fuel remaining. Empty tanks cost a heart.</p><p><b>3 · Divert</b> to send a flight away for 50 points.</p><p>Open <b>Crew</b> to invite up to four friends or pass control of a flight. Space pauses the whole room.</p><button id="ok">Got it</button>')
dialog.addEventListener('click',e=>{if(e.target.id==='ok')closePanel()})
$('pause').onclick=()=>{
 if(state?.phase==='ready')show('ready','<h2>Ready for takeoff?</h2><p>The clock is stopped until the first command.</p><button id="ok">Back to tower</button>')
 else send('pause')
}
$('sound').onclick=()=>{
 muted=!muted
 $('sound').innerHTML=icon(muted?'volume-x':'volume-2')
 createIcons({icons})
}
document.addEventListener('click',e=>{if(e.target.closest('button'))beep()})
const commands=['clear','hold','divert']
for(const action of commands)$(action).onclick=()=>{
 const p=state?.planes.find(a=>a.id===selected)
 send(action==='clear'&&p?.state==='At gate'&&services[p.step]?'service':action)
}
document.addEventListener('keydown',e=>{
 if(!state||e.repeat||e.target.tagName==='INPUT')return
 if(e.code==='Space'&&(!panel||panel==='paused'||panel==='ready')){
 e.preventDefault()
 if(panel==='ready')closePanel()
 else $('pause').click()
 }else if(!panel&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&['ArrowLeft','ArrowRight'].includes(e.key)&&state.planes.length){
 e.preventDefault()
 const planes=state.planes,index=planes.findIndex(p=>p.id===selected)
 select(planes[(index+(e.key==='ArrowRight'?1:-1)+planes.length)%planes.length].id)
 }else if(!panel&&commands[e.key-1])$(commands[e.key-1]).click()
})
if(/^[A-Z0-9]{6}$/.test(code))connect(code)
else{
 show('lobby','<h2>Runway Roulette</h2><p>1–5 controllers · 4-minute shifts</p><button id="create">Create room</button><p>Play solo or invite friends from Crew.</p><form><input aria-label="Room code" placeholder="Room code" maxlength="6" pattern="[a-zA-Z0-9]{6}" required><button>Join room</button></form>',false)
 const enter=room=>{
 dialog.querySelectorAll('button').forEach(b=>b.disabled=true)
 connect(room)
 }
 $('create').onclick=()=>enter('new')
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();enter(e.target.querySelector('input').value.toUpperCase())}
}
dialog.addEventListener('click',e=>{
 if(e.target.id==='new'){location.hash='';location.reload()}
 if(e.target.id==='retry')location.reload()
})
