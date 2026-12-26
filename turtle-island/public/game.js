const menu = [
  {name:'包子', pinyin:'bāo zi', icon:'♨️', count:'个', countPinyin:'gè'},
  {name:'饺子', pinyin:'jiǎo zi', icon:'🥟', count:'盘', countPinyin:'pán'},
  {name:'豆浆', pinyin:'dòu jiāng', icon:'🥛', count:'杯', countPinyin:'bēi'},
  {name:'牛奶', pinyin:'niú nǎi', icon:'🥛', count:'杯', countPinyin:'bēi'}
];
const orders = [[0,2],[1,3],[1,2]];
const praise = ['「刚刚好！豆浆是客人的，别偷喝啦。」','「饺子来了！我可以闻一下吗？」','「这张船票送给你们，下次去灯塔看看吧！」'];
const playerIds = {JJ:'jj','豆豆':'doudou'};
const defaults = () => ({mode:'food',pinyin:false,food:0,words:0});
const profiles = Object.fromEntries(['JJ','豆豆','一起玩'].map(name => [name,defaults()]));
const storageKey = 'turtle-island-cloud-progress-v1';
function storedProfiles() {
  try { return JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { return {}; }
}
function validProgress(value) { return Number.isInteger(value) && value >= 0 && value <= orders.length; }
{
  const saved = storedProfiles();
  for (const [name, profile] of Object.entries(profiles)) {
    const entry = saved?.[name];
    if (!entry) continue;
    profile.mode = entry.mode === 'words' ? 'words' : 'food';
    profile.pinyin = entry.pinyin === true;
    for (const mode of ['food','words']) {
      if (validProgress(entry[mode])) profile[mode] = entry[mode];
    }
  }
}
const get = id => document.getElementById(id);
let player = 'JJ';
let selection = [];
let solved = false;
let revealed = false;
let message = '';
let cloudScores = null;
let savingOrder = false;
let scoreRead = 0;
function save() {
  const saved = storedProfiles();
  saved[player] = profiles[player];
  try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch {}
}
function renderScores() {
  get('score-jj').textContent = cloudScores ? cloudScores.jj + ' 分' : '—';
  get('score-doudou').textContent = cloudScores ? cloudScores.doudou + ' 分' : '—';
  get('score-row-jj').dataset.active = player === 'JJ';
  get('score-row-doudou').dataset.active = player === '豆豆';
}
function acceptScores(scores) {
  if (!Number.isSafeInteger(scores?.jj) || scores.jj < 0 ||
      !Number.isSafeInteger(scores?.doudou) || scores.doudou < 0) throw Error('Invalid score response');
  cloudScores = {
    jj: Math.max(cloudScores?.jj ?? 0, scores.jj),
    doudou: Math.max(cloudScores?.doudou ?? 0, scores.doudou)
  };
  get('sync-note').textContent = '积分已同步';
  get('sync-retry').hidden = true;
  renderScores();
}
function showSyncError() {
  get('sync-note').textContent = '暂时连不上积分服务。';
  get('sync-retry').hidden = false;
}
async function refreshScores() {
  const read = ++scoreRead;
  try {
    const response = await fetch('/api/scores',{cache:'no-store'});
    if (response.status === 401) { window.location.replace('/login'); return; }
    if (!response.ok) throw Error('Score read failed');
    const scores = await response.json();
    if (read === scoreRead) acceptScores(scores);
  } catch {
    if (read === scoreRead) showSyncError();
  }
}
get('sync-retry').addEventListener('click',refreshScores);
window.addEventListener('focus',refreshScores);
function resetOrder() { selection=[]; solved=false; revealed=false; message=''; }
function current() {
  const profile = profiles[player];
  return {profile, words:profile.mode==='words', step:profile[profile.mode]};
}
function phrase(food) { return {name:'一'+food.count+food.name,pinyin:(food.count==='个'?'yí':'yì')+' '+food.countPinyin+' '+food.pinyin}; }
function sentenceParts(order) { return [{name:'我想要',pinyin:'wǒ xiǎng yào'},phrase(menu[order[0]]),{name:'和',pinyin:'hé'},phrase(menu[order[1]])]; }
function itemButton(item, extraClass, onClick, showPinyin) {
  const button=document.createElement('button');
  button.type='button'; button.className=extraClass;
  if (item.icon) {
    const icon=document.createElement('span'); icon.className='icon'; icon.textContent=item.icon; icon.setAttribute('aria-hidden','true');
    icon.style.background = {'包子':'#ffdda7','饺子':'#ffe5cd','豆浆':'#ffe3a0','牛奶':'#f7fafb'}[item.name];
    icon.style.borderRadius='999px'; icon.style.padding='3px 9px';
    button.append(icon);
  }
  button.append(document.createTextNode(item.name));
  if (showPinyin) {const span=document.createElement('small'); span.className='latin'; span.textContent=item.pinyin; button.append(span);}
  button.addEventListener('click',onClick);
  return button;
}
function renderFeedback() { get('feedback').textContent=message; get('feedback').classList.toggle('good',solved); }
function renderSelection() {
  const {profile,words,step}=current();
  const options=words?sentenceParts(orders[step]):menu;
  get('selection').replaceChildren();
  if (!selection.length) {
    const hint=document.createElement('span');hint.className='empty';hint.textContent=words?'点词卡，把句子放在这里。':'点食物，或把食物拖进托盘。';get('selection').append(hint);
  }
  selection.forEach((id,position)=>{
    const button=itemButton({...options[id],icon:null},'tile',()=>{
      selection.splice(position,1);message='';renderChoices();renderSelection();renderFeedback();
      get('choices').querySelector('[data-option="'+id+'"]')?.focus();
    },profile.pinyin);
    button.setAttribute('aria-label','移除 '+options[id].name);
    button.disabled=solved||savingOrder;
    get('selection').append(button);
  });
  get('clear').disabled=solved||savingOrder||!selection.length;
  get('submit').disabled=savingOrder||(!solved&&selection.length!==(words?4:2));
  get('submit').textContent=savingOrder?'保存积分中…':solved?(step===orders.length-1?'领取船票':'下一单'):(words?'检查句子':'送餐');
}
function add(id) {
  const {words}=current();
  if (solved||savingOrder||selection.length>=(words?4:2)||selection.includes(id)) return;
  selection.push(id); message=''; renderChoices(); renderSelection(); renderFeedback();
}
function renderChoices() {
  const {profile,words,step}=current();
  const options=words?sentenceParts(orders[step]):menu;
  const display=words?[[2,0,3,1],[1,3,0,2],[3,2,1,0]][step]:[0,1,2,3];
  get('choices').replaceChildren(...display.map(id=>{
    const button=itemButton(options[id],words?'tile':'food',()=>{
      add(id);
      const next=get('choices').querySelector('button:not(:disabled)');
      (selection.length===(words?4:2)?get('submit'):next)?.focus();
    },profile.pinyin);
    button.dataset.option=id; button.disabled=solved||savingOrder||selection.includes(id);
    if (!words&&!button.disabled) {
      button.draggable=true;
      button.addEventListener('dragstart',event=>event.dataTransfer.setData('application/x-turtle-food',String(id)));
    }
    return button;
  }));
}
function render() {
  const {profile,words,step}=current();
  get('players').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.player===player));
  get('modes').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===profile.mode));
  get('pinyin').setAttribute('aria-pressed',profile.pinyin);
  get('record').textContent=player+' · 配餐 '+profile.food+'/3 · 拼句 '+profile.words+'/3';
  renderScores();
  get('counter').textContent=step===orders.length?'通关':'订单 '+(step+1)+' / '+orders.length;
  get('play').hidden=step===orders.length; get('done').hidden=step!==orders.length;
  if (step===orders.length) {
    get('done-title').textContent='🎟️ '+(player==='一起玩'?'你们':player)+'拿到灯塔船票啦！';
    get('done-text').textContent=words?'你拼好了三张中文订单。':'你用中文帮小龟送出了三份早餐。';
    return;
  }
  get('help').textContent=player==='一起玩'
    ? ((step%2===0?'JJ':'豆豆')+'听订单，'+(step%2===0?'豆豆':'JJ')+(words?'排词卡。下一单交换。':'选食物。下一单交换。')+'一起玩是练习模式。')
    : (words?'听一听，把四张词卡按顺序排好。':'听一听，给客人挑两样食物。');
  get('tray-label').textContent=words?'我的句子':'我的托盘';
  renderClue();renderChoices();renderSelection();renderFeedback();
}
function renderClue() {
  const {profile,step}=current();
  const parts=sentenceParts(orders[step]);
  get('order').textContent=revealed?parts.map(part=>part.name).join('')+'。':'客人想要什么？';
  get('order-pinyin').textContent=revealed&&profile.pinyin?parts.map(part=>part.pinyin).join(' ')+'。':'';
  get('reveal').textContent=revealed?'藏起订单':'看订单';
  get('reveal').setAttribute('aria-pressed',revealed);
}
function stopSpeech() { window.speechSynthesis?.cancel(); }
function speechFallback() {
  revealed=true; renderClue(); message='这台设备暂时读不出中文，可以看文字订单。'; renderFeedback();
}
get('speak').addEventListener('click',()=>{
  if (!window.speechSynthesis||!window.SpeechSynthesisUtterance) return speechFallback();
  stopSpeech();
  const {step}=current();
  const utterance=new SpeechSynthesisUtterance(sentenceParts(orders[step]).map(part=>part.name).join('')+'。');
  const voices=speechSynthesis.getVoices();
  const voice=voices.find(v=>/^zh[-_]CN$/i.test(v.lang))||voices.find(v=>/^zh(?:$|[-_](?:Hans|SG|TW))/i.test(v.lang));
  if(voice) utterance.voice=voice;
  utterance.lang=voice?.lang||'zh-CN';utterance.rate=.84;
  utterance.onerror=event=>{if(!['canceled','interrupted'].includes(event.error)) speechFallback();};
  speechSynthesis.speak(utterance);
});
get('reveal').addEventListener('click',()=>{revealed=!revealed;renderClue();});
get('players').addEventListener('click',event=>{
  const name=event.target.closest('button')?.dataset.player;
  if (!savingOrder&&name&&name!==player) {stopSpeech();player=name;resetOrder();render();refreshScores();}
});
get('modes').addEventListener('click',event=>{
  const mode=event.target.closest('button')?.dataset.mode;
  if (!savingOrder&&mode&&mode!==profiles[player].mode) {stopSpeech();profiles[player].mode=mode;save();resetOrder();render();}
});
get('pinyin').addEventListener('click',()=>{profiles[player].pinyin=!profiles[player].pinyin;save();render();});
get('tray').addEventListener('dragover',event=>{if(event.dataTransfer.types.includes('application/x-turtle-food')) event.preventDefault();});
get('tray').addEventListener('drop',event=>{
  const id=event.dataTransfer.getData('application/x-turtle-food');
  if (!current().words&&/^[0-3]$/.test(id)) {event.preventDefault();add(Number(id));}
});
get('clear').addEventListener('click',()=>{selection=[];message='';renderChoices();renderSelection();renderFeedback();get('choices').querySelector('button')?.focus();});
get('submit').addEventListener('click',async()=>{
  if (savingOrder) return;
  const {profile,words,step}=current();
  if (solved) {
    stopSpeech();profile[profile.mode]++;save();resetOrder();render();
    get(profile[profile.mode]===orders.length?'restart':'speak').focus();
    return;
  }
  const expected=words?[0,1,2,3]:orders[step];
  solved=selection.length===expected.length&&expected.every((id,index)=>words?selection[index]===id:selection.includes(id));
  if (solved) {
    message = praise[step];
    if (player !== '一起玩') {
      savingOrder = true;
      get('players').querySelectorAll('button').forEach(button=>button.disabled=true);
      get('modes').querySelectorAll('button').forEach(button=>button.disabled=true);
      renderChoices();renderSelection();
      try {
        const response = await fetch('/api/orders',{
          method:'POST',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({player:playerIds[player],mode:profile.mode,step,answer:selection})
        });
        if (response.status === 401) { window.location.replace('/login'); return; }
        if (!response.ok) throw Error('Score write failed');
        const result = await response.json();
        ++scoreRead;
        acceptScores(result.scores);
        if (result.added) message += ' ' + player + ' +' + result.added + ' 分！';
      } catch {
        solved = false;
        message = '答案正确！暂时没能确认积分，点一下再试。';
        showSyncError();
      } finally {
        savingOrder = false;
        get('players').querySelectorAll('button').forEach(button=>button.disabled=false);
        get('modes').querySelectorAll('button').forEach(button=>button.disabled=false);
      }
    }
  }
  else if (words) {message='小龟提醒你：「先找‘我想要’，再用‘和’连起两样食物。」';}
  else {
    const wrong=selection.find(id=>!expected.includes(id));
    message=wrong===undefined?'再听一遍，客人要两样食物。':'「'+menu[wrong].name+'是我想吃的！」另一颗头说：「再听听客人的订单吧。」';
  }
  renderChoices();renderSelection();renderFeedback();
});
get('restart').addEventListener('click',()=>{const {profile}=current();profile[profile.mode]=0;save();resetOrder();render();get('speak').focus();});
render();
refreshScores();
