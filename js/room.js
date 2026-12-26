/*
 * room.js
 * Gra na własnych urządzeniach (dodatek): mapa i dziennik na wspólnym ekranie, a karty, notatnik i wyniki badań na telefonach.
 * Telefon dostaje tylko dane swojego inspektora i wysyła prośby o ruch; o wszystkim decyduje wspólny ekran.
 * Bez pokoju gra działa przy jednym komputerze i niczego nie wysyła. Połączenie: js/core/kapi-room.js (kopia modułu, nie zmieniać tutaj).
 */
const Room=(()=>{
  const KR=window.CappyRoom,HASH=location.hash,MEMO='inspektor-telefon';
  let host=null,guest=null,opening=false,queued=false,msg='';
  /* --- wspólne --- */
  function opts(){const q=new URLSearchParams(location.search),o={app:'inspektorsrodowiska',lang:LANG,nicks:'generated'};
    if(!/^https?:$/.test(location.protocol))o.joinUrl='https://app.cappysoft.pl/Inspektor-Srodowiska/';
    if(/^\d+$/.test(q.get('broker')||'')){o.brokers=['ws://127.0.0.1:'+q.get('broker')];o.rtc=false}  // testy: tools/room-test.js
    if(q.has('local'))o.local=true;                                                                    // karty jednej przeglądarki, bez internetu
    return o}
  const problem=()=>KR?KR.support():'unsupported';
  const say=t=>{msg=t||'';const e=$('#roomMsg');if(e)e.textContent=msg};
  const err=e=>say(KR?KR.errorText(e,LANG):'CappyRoom');
  const seatOf=p=>p&&/^t\d$/.test(p.team||'')?+p.team[1]:-1;
  const phones=i=>host?host.people.filter(p=>p.online&&!p.pilot&&seatOf(p)===i).length:0;
  const on=()=>!!(host&&S&&S.room);
  /** Zostawia tylko bieżący język w danych przygotowanych w dwóch wersjach. */
  const one=o=>Array.isArray(o)?o.map(one):o&&typeof o==='object'?('pl' in o&&'en' in o?{[LANG]:one(o[LANG])}:Object.fromEntries(Object.entries(o).map(([k,v])=>[k,one(v)]))):o;

  /** Dane z sieci trafiają do szablonów HTML, więc znaki, które mogłyby otworzyć znacznik albo atrybut, zamieniamy na zwykłe cudzysłowy. */
  const plain=s=>s.replace(/[<>"]/g,c=>({'<':'‹','>':'›','"':'”'}[c]));
  const safe=o=>typeof o==='string'?plain(o):Array.isArray(o)?o.map(safe):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).map(([k,v])=>[plain(k),safe(v)])):o;

  /* --- okna --- */
  function dialog(title,fill){const d=document.createElement('dialog');d.className='room-dlg';d.innerHTML=`<div class="sheethead"><h2>${title}</h2><button class="btn" type="button">${T('Zamknij','Close')}</button></div><div class="kr"></div>`;
    document.body.append(d);const ui=fill(d.querySelector('.kr'),d);d.querySelector('.btn').onclick=()=>d.close();d.onclose=()=>{ui.destroy();d.remove()};d.showModal()}
  function showCode(){if(host)dialog(T('Dołącz telefonem','Join with a phone'),(el,d)=>{const a=KR.ui.host(el,host,{lang:LANG});const x=document.createElement('details');
    x.innerHTML=`<summary>${T('Osoby i przydział do inspektorów','People and their inspectors')}</summary><p class="note">${T('Nie pokazuj tej listy na wspólnym ekranie.','Do not show this list on the shared screen.')}</p><div class="kr"></div>`;d.append(x);const b=KR.ui.people(x.querySelector('.kr'),host,{lang:LANG});return{destroy(){a.destroy();b.destroy()}}})}
  function showJoin(){if(problem())return err(problem());dialog(T('Mam kod pokoju','I have a room code'),(el,d)=>KR.ui.join(el,opts(),{lang:LANG,onJoin:r=>{d.close();useGuest(r)}}))}

  /* --- wspólny ekran --- */
  async function open(){if(host)return showCode();if(opening)return;if(problem())return err(problem());opening=true;say(T('Otwieram pokój…','Opening the room…'));
    try{const h=await KR.create(opts());say('');useHost(h);showCode()}catch(e){err(e)}opening=false}
  function useHost(h){host=h;UI.setupRoom=true;h.on('people status',()=>{seats();publish()});h.on('message',ask);
    h.on('end',()=>{const was=S&&S.room;host=null;document.querySelectorAll('.room-dlg').forEach(d=>d.close());if(was)local();render()});
    const s=h.hostData;if(s&&s.play){try{const x=JSON.parse(localStorage.getItem(KEY));if(x&&x.v===2&&x.room){S=x;UI.ov=S.phase==='end'?'end':null}}catch(e){}}
    if(!on())teams();render()}
  const seatName=i=>S?pname(S.players[i]):(UI.names[i]||'').trim()||T('Inspektor ','Inspector ')+(i+1);
  function teams(){host.setTeams(Array.from({length:S?S.players.length:UI.setupN},(_,i)=>({id:'t'+i,name:seatName(i),color:COLORS[i]})),'auto')}
  /** Koniec pokoju w trakcie sprawy: gramy dalej przy jednym komputerze, zaczynając od zasłony. */
  function local(){S.room=false;if(S.phase!=='play')return;if(S.stage==='done')nextTurn();else{S.stage='curtain';S.reach=null;S.actUI=null;S.last=null;UI.ov='curtain'}}
  function setupHTML(){const r=!!UI.setupRoom;return `<h3>${T('Urządzenia','Devices')}</h3><div class="seg"><button data-room="one" aria-pressed="${!r}">${T('Jeden komputer','One computer')}</button><button data-room="many" aria-pressed="${r}">${T('Własne telefony','Own phones')}</button></div>
    ${r?`<p class="note">${T('Tutaj zostaje mapa i dziennik, a karty, notatnik i wyniki badań każdy ma u siebie. Jednym inspektorem może grać kilka osób. Pokój potrzebuje internetu.','The map and the log stay here; everyone keeps their cards, notebook and test results on their own phone. Several people can play one inspector. The room needs the internet.')}</p><div class="row"><button class="btn primary" data-room="open">${host?T('Pokaż kod','Show the code')+' · '+host.displayCode:T('Otwórz pokój','Open a room')}</button><span id="roomSeats"></span></div>`:''}<p id="roomMsg" class="note" role="status">${esc(msg)}</p>`}
  function seats(){const e=$('#roomSeats');if(e)e.innerHTML=host?Array.from({length:UI.setupN},(_,i)=>`<span class="pill"><span class="dot" style="background:${COLORS[i]}"></span>${T('telefony','phones')}: <b>${phones(i)}</b></span>`).join(' '):'';
    const b=$('#startGame');if(b)b.disabled=!!UI.setupRoom&&!canStart();const t=$('#roomTurn');if(t&&on())t.textContent=turnInfo()}
  const canStart=()=>host&&Array.from({length:UI.setupN},(_,i)=>phones(i)).every(Boolean);
  function bindSetup(el){el.querySelectorAll('[data-room]').forEach(b=>b.onclick=()=>{const v=b.dataset.room;if(v==='open')return open();if(v==='join')return showJoin();grabNames();UI.setupRoom=v==='many';renderOv()});seats()}
  function setupChanged(){if(host&&!S)teams()}
  function begin(){S.room=!!(UI.setupRoom&&host);if(S.room){S.gid=Date.now();S.seq=0;teams()}}
  const turnInfo=()=>phones(S.cur)?{roll:T('Rzuca kostką albo zostaje na miejscu.','Rolling the die or staying put.'),move:T('Wybiera cel na mapie.','Choosing a destination.'),act:T('Wybiera akcję.','Choosing an action.'),done:T('Czyta wynik i robi notatki.','Reading the result and taking notes.')}[S.stage]||'':T('Brak połączonego telefonu. Pokaż kod albo pomiń turę.','No phone connected. Show the code or skip the turn.');
  function turnHTML(){const p=curP();return `<section class="card turn" style="--pc:${p.color}"><div class="turnhead"><div><div class="eyebrow">${T('Tura · runda','Turn · round')} ${S.round}</div><h2>${esc(pname(p))}</h2><div class="where">${esc(nName(p.pos))}</div></div>${S.stage==='move'?dieHTML(S.rawRoll):''}</div><p class="instr" id="roomTurn">${turnInfo()}</p><div class="row"><button class="btn" data-a="roomcode">${T('Kod pokoju','Room code')} · ${host.displayCode}</button><button class="btn small ghost" data-a="roomskip">${T('Pomiń turę','Skip turn')}</button></div></section>`}
  function skip(){if(on()&&S.phase==='play'&&confirm(T(`Pominąć turę: ${pname(curP())}?`,`Skip the turn of ${pname(curP())}?`))){S.seq++;endTurn()}}

  /** Prośba z telefonu. Sprawdza osobę, etap tury i wartość, a dopiero potem uruchamia zwykłą funkcję gry. */
  function ask(m){const d=m.data||{},v=d.v,seat=seatOf(m.person);if(m.type!=='act'||!on())return m.reject('invalid');
    if(S.phase!=='play'||seat!==S.cur||d.q!==S.seq)return m.reject('closed');
    const p=curP(),st=S.stage,can=id=>st==='act'&&actionsFor(p.pos).some(a=>a.id===id&&!a.dis),X={
      roll:()=>st==='roll'&&rollDie,stay:()=>(st==='roll'||st==='move')&&stayHere,move:()=>st==='move'&&typeof v==='string'&&Object.hasOwn(S.reach,v)&&(()=>moveTo(v)),
      test:()=>can('test')&&REAG.some(r=>r.id===v&&(!r.max||p.inv[v]>0))&&(()=>doTest(v)),deck:()=>({plant:'docs',office:'office',village:'village',fish:'fish'})[v]&&can({plant:'docs',office:'office',village:'village',fish:'fish'}[v])&&(()=>readDeck(v)),
      refill:()=>can('refill')&&doRefill,skip:()=>st==='act'&&skipAction,conf:()=>can('conf')&&v&&SUB_IDS.includes(v.s)&&ROUTE_IDS.includes(v.r)&&(()=>doConfront(v.s,v.r)),
      follow:()=>st==='done'&&S.last&&S.last.o&&S.last.o.pl.follow&&doFollow,end:()=>st==='done'&&endTurn,
      accuse:()=>!p.out&&['roll','act','done','move'].includes(st)&&v&&SUB_IDS.includes(v.s)&&PLANT_IDS.includes(v.p)&&ROUTE_IDS.includes(v.r)&&JUST.some(j=>j.id===v.j)&&(()=>submitAccusation({s:v.s,p:v.p,r:v.r,j:v.j,eq:Number.isInteger(v.eq)?v.eq:null}))};
    const run=Object.hasOwn(X,d.a)&&X[d.a]();if(!run)return m.reject('invalid');m.reply(true);S.seq++;run()}

  function publish(){if(!host||queued)return;queued=true;queueMicrotask(()=>{queued=false;if(host)send()})}
  function send(){if(!on()){host.setHostData(null);return host.setState({lang:LANG,phase:'lobby'})}
    host.setHostData({play:1});const end=S.phase==='end',e=curEvent();
    host.setState({lang:LANG,phase:S.phase,gid:S.gid,seq:S.seq,cfg:S.cfg,cur:S.cur,round:S.round,stage:S.stage,roll:S.roll,rawRoll:S.rawRoll||null,reach:S.reach,ev:e?{id:e.id,t:e.t,x:e.x}:null,eventRound:S.eventRound,timeLeft:S.timeLeft,paused:S.paused,finalRound:S.finalRound,winner:S.winner,endReason:S.endReason,bonus:S.bonus,
      sol:end?S.sol:null,log:one(S.log.slice(0,80)),players:S.players.map(p=>({idx:p.idx,name:p.name,color:p.color,pos:p.pos,out:p.out,suspended:p.suspended,n:p.hand.length,stats:end?p.stats:null}))});
    for(const q of host.people){const i=seatOf(q),p=S.players[i];if(p)host.setData(q.id,{gid:S.gid,seq:S.seq,lang:LANG,seat:i,hand:p.hand,inv:p.inv,auto:p.auto,ev:one(p.ev),last:i===S.cur&&S.stage==='done'?one(S.last):null})}}

  /* --- telefon --- */
  let memo={},busy=false,mine=false;
  const seat=()=>guest&&guest.data&&guest.data.seat;
  function useGuest(r){guest=r;S=null;UI.ov=null;document.body.classList.add('is-guest');try{memo=JSON.parse(localStorage.getItem(MEMO))||{}}catch(e){}
    // zwykłe funkcje gry zamieniają się w prośby do wspólnego ekranu
    rollDie=()=>act('roll');stayHere=()=>act('stay');moveTo=v=>act('move',v);doTest=v=>act('test',v);readDeck=v=>act('deck',v);doRefill=()=>act('refill');skipAction=()=>act('skip');
    doConfront=(s,r2)=>act('conf',{s,r:r2});doFollow=()=>act('follow');endTurn=()=>act('end');submitAccusation=a=>act('accuse',a);
    save=()=>{if(!S||!S.players)return;const p=S.players[seat()];if(p)memo={gid:S.gid,seat:seat(),marks:p.marks,notes:p.notes,report:S.report};try{localStorage.setItem(MEMO,JSON.stringify(memo))}catch(e){}};
    tickTimer=()=>{const now=Date.now(),dt=now-lastTick;lastTick=now;if(!S||S.phase!=='play'||S.timeLeft==null||S.paused||S.finalRound)return;S.timeLeft=Math.max(0,S.timeLeft-dt);const el=$('#timer');if(el)el.textContent=fmtTime(S.timeLeft);const pill=$('#timerpill');if(pill)pill.classList.toggle('alert',S.timeLeft<5*60000)};
    r.on('state data status end',compose);compose()}
  function act(a,v){if(busy||!S)return;busy=true;say('');document.body.classList.add('is-busy');const done=()=>{busy=false;document.body.classList.remove('is-busy')};
    guest.send('act',{a,v,q:S.seq}).then(()=>{done();if(a==='accuse')closeOv()},e=>{done();say(e&&e.code==='closed'?T('Ten ruch już wykonano.','That move has already been made.'):KR.errorText(e,LANG))})}
  /** Składa stan gry z części wspólnej i własnych danych. Cudzych kart i rozwiązania telefon nie zna. */
  function compose(){const s=safe(guest.state||{}),d=safe(guest.data||{});if(s.lang&&s.lang!==LANG&&(!s.players||d.lang===s.lang||d.gid!==s.gid)){LANG=s.lang;document.documentElement.lang=LANG}
    if(['ended','kicked','left','replaced'].includes(guest.status)||!s.players||d.gid!==s.gid){S=null;UI.ov=null;mine=false;return render()}
    if(d.seq!==s.seq||d.lang!==s.lang)return; // część wspólna i własna przychodzą osobno: czekamy, aż opisują ten sam ruch
    const old=S&&S.gid===s.gid?S:null,m=memo.gid===s.gid&&memo.seat===d.seat?memo:{};lastTick=Date.now();
    S={v:2,phone:true,gid:s.gid,seq:s.seq,phase:s.phase,cfg:s.cfg,cur:s.cur,round:s.round,stage:s.stage,roll:s.roll,rawRoll:s.rawRoll,reach:s.reach,evList:{[LANG]:[s.ev]},evI:s.ev?0:-1,eventRound:s.eventRound,timeLeft:s.timeLeft,paused:s.paused,finalRound:s.finalRound,winner:s.winner,endReason:s.endReason,bonus:s.bonus,sol:s.sol,log:s.log,last:d.last,
      actUI:old&&old.seq===s.seq?old.actUI:null,report:old?old.report:m.report||{},
      players:s.players.map((p,i)=>Object.assign({hand:Array(p.n).fill(''),inv:{},marks:{},auto:{},ev:[],notes:'',stats:{tests:0,docs:0,conf:0}},p,{stats:p.stats||{tests:0,docs:0,conf:0}},i===d.seat?{hand:d.hand,inv:d.inv,auto:d.auto,ev:d.ev,marks:m.marks||{},notes:m.notes||''}:{}))};
    const my=S.phase==='play'&&S.cur===d.seat;if(UI.ov==='accuse'&&!my)UI.ov=null;if(S.phase==='end'&&(!old||old.phase!=='end'))UI.ov='end';
    if(S.phase==='end'&&UI.ph!=='mapa')UI.ph='ruch';if(my&&!mine){UI.tab='akcje';UI.ph='ruch';if(navigator.vibrate)try{navigator.vibrate(120)}catch(e){}}mine=my;keep(render)}
  /** Odświeżenie ekranu nie może zabrać kursora z notatek ani cofnąć wyboru w formularzu. */
  function keep(f){const a=document.activeElement,id=a&&a.id,c=a&&a.selectionStart,e=a&&a.selectionEnd,v={};['cs','cr'].forEach(k=>{const x=$('#'+k);if(x)v[k]=x.value});const sh=$('#ov .sheet'),top=sh?sh.scrollTop:0;
    f();for(const k in v){const x=$('#'+k);if(x)x.value=v[k]}const s2=$('#ov .sheet');if(s2)s2.scrollTop=top;const x=id&&document.getElementById(id);if(x&&x!==document.activeElement){x.focus({preventScroll:true});if(x.tagName==='TEXTAREA')try{x.setSelectionRange(c,e)}catch(q){}}}
  function waiting(){const over=['ended','kicked','left','replaced'].includes(guest.status);const h=over?(guest.status==='replaced'?KR.errorText('replaced',LANG):T('Pokój jest zamknięty','The room is closed')):T('Jesteś w pokoju','You are in the room');
    $('#root').innerHTML=`<section class="sheet room-wait"><div class="eyebrow">${T('Inspektor Środowiska','Environmental Inspector')}</div><h2>${esc(h)}</h2>${over?'':`<p>${T('Sprawa zacznie się, gdy otworzy ją osoba prowadząca. Na tym telefonie zobaczysz swoje karty, notatnik i wyniki badań. Nie pokazuj ich innym inspektorom.','The case starts when the host opens it. This phone will show your cards, notebook and test results. Do not show them to other inspectors.')}</p>`}<div class="row"><button class="btn" data-a="roomleave">${T('Wyjdź z pokoju','Leave the room')}</button>${themeSeg()}</div></section>`;
    $('#root [data-a]').onclick=leave;renderOv()}
  /** Na wąskim ekranie widać jedną część naraz, a przełącza się je na dole. Układ: css/room.css. */
  function setPh(k){UI.ph=k;if(k==='mapa')UI.tab='dziennik';else if(k!=='ruch')UI.tab=k;document.body.dataset.ph=k}
  function navHTML(){const p=S.players[seat()];if(!p)return '';const X=[['ruch',S.phase==='end'?T('Wynik','Result'):T('Ruch','Move')],['akcje',T('Notatnik','Notebook')],['dowody',T('Dowody','Evidence'),p.ev.length],['karty',T('Karty','Cards')],['mapa',T('Mapa','Map')]];
    document.body.dataset.ph=UI.ph;document.body.classList.toggle('my-turn',S.phase==='play'&&S.cur===seat());
    return `<nav class="phnav" aria-label="${T('Części gry','Parts of the game')}">${X.filter(([k])=>S.phase!=='end'||k==='ruch'||k==='mapa').map(([k,l,n])=>`<button type="button" data-ph="${k}" aria-pressed="${UI.ph===k}">${l}${n?` <b>${n}</b>`:''}</button>`).join('')}</nav>`}
  function guestTurnHTML(){const p=curP();return `<section class="card turn" style="--pc:${p.color}"><div class="eyebrow">${T('Tura · runda','Turn · round')} ${S.round}</div><h2>${T('Teraz','Now')}: ${esc(pname(p))}</h2><p class="instr">${T('W tym czasie przejrzyj dowody i uzupełnij notatnik.','Meanwhile, go through your evidence and fill in the notebook.')}</p></section>`}
  function leave(){try{guest.leave()}catch(e){}history.replaceState(null,'',location.pathname+location.search);location.reload()}

  async function boot(){if(problem())return;
    try{const h=await KR.resumeHost(opts());if(h)return useHost(h);const g=await KR.resumeJoin(opts());if(g)return useGuest(g)}catch(e){err(e)}
    if(KR.parseJoin(HASH)){history.replaceState(null,'',location.pathname+location.search+HASH);showJoin()}}
  return{boot,on,publish,navHTML,setPh,setupHTML,bindSetup,setupChanged,begin,turnHTML,guestTurnHTML,waiting,skip,showCode,leave,local,seat,msg:()=>msg,get host(){return host},get guest(){return guest}}})();
