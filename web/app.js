import {Chess} from './chess.js'
import {analyze} from './engine.js'
const $ = id=>document.getElementById(id)
let games=[], index=0, cursor=0, profile, controller
const status = s=>$('status').textContent=s
const download = (name,data)=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data)]))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function board(fen){
  const squares=new Chess(fen).board().flat()
  $('board').replaceChildren(...squares.map((piece,i)=>{
    const cell=document.createElement('i')
    if((i+Math.floor(i/8))%2) cell.className='dark'
    if(piece){
      if(piece.color==='w') cell.classList.add('white')
      cell.textContent='♚♛♜♝♞♟'['kqrbnp'.indexOf(piece.type)]
    }
    return cell
  }))
}
function selectMove(n){
  const list=games[index].moves, m=list[n]
  cursor=n
  board(m.fen_before)
  $('position').textContent='Before '+m.side+' played '+m.move
  $('line').textContent='Best line · '+m.best_line
  $('prev').disabled=!n
  $('next').disabled=n===list.length-1
  const buttons=$('moves').children
  for(const b of buttons) b.classList.remove('active')
  buttons[n].classList.add('active')
  $('moves').scrollTop=buttons[n].offsetTop-buttons[0].offsetTop-80
}
function render(i=0){
  index=i
  $('review').hidden=!games.length
  $('history').replaceChildren(...games.map(({headers:h},j)=>new Option(
    (h.White||'White')+' vs '+(h.Black||'Black')+' · '+h.Result,j)))
  $('history').selectedIndex=i
  $('moves').replaceChildren()
  if(!games.length){
    board()
    $('prev').disabled=$('next').disabled=true
    $('position').textContent='Starting position'
    $('line').textContent=$('summary').textContent=''
    return
  }
  const game=games[i]
  $('summary').textContent=['white','black'].map(side=>{
    const rows=game.moves.filter(m=>m.side===side && m.centipawn_loss!=null)
    return side+' '+(rows.length?Math.round(rows.reduce((s,m)=>s+m.centipawn_loss,0)/rows.length):'—')
  }).join('   /   ')+' · average cp loss (mates excluded)'
  game.moves.forEach((m,j)=>{
    const b=document.createElement('button'), a=m.after
    const score=a.white_cp==null?(a.white_mate_sign>0?'+':'−')+'M'+Math.abs(a.white_mate):(a.white_cp/100).toFixed(2)
    b.textContent=Math.ceil(m.ply/2)+(m.side==='white'?'. ':'… ')+m.move+'     '+score+'     '+(m.centipawn_loss==null?'mate':m.centipawn_loss+' cp')
    b.onclick=()=>selectMove(j)
    $('moves').append(b)
  })
  selectMove(0)
}
async function busy(fn){
  if(controller)return
  controller=new AbortController()
  const controls=['create','login','run','pick','remove','demo']
  controls.forEach(k=>$(k).disabled=true)
  try{await fn(controller.signal)}
  catch(e){status(controller.signal.aborted?'Stopped.':e.message)}
  finally{
    controller=null
    $('cancel').hidden=true
    controls.forEach(k=>$(k).disabled=false)
  }
}
async function save(next){
  if(profile){
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},profile.key,new TextEncoder().encode(JSON.stringify(next)))
    let raw=''
    for(const byte of new Uint8Array(data)) raw+=String.fromCharCode(byte)
    localStorage.setItem(profile.id,JSON.stringify({iv:[...iv],data:btoa(raw)}))
  }
  games=next
  render()
  status(profile?'Saved in this browser.':'Guest review · Export to keep a copy.')
}
async function unlock(token,create){
  if(!/^[a-f0-9-]{36}$/.test(token.id)||token.k?.length!==32)throw Error('Invalid login key.')
  const id='stockfish-coach:'+token.id
  const key=await crypto.subtle.importKey('raw',new Uint8Array(token.k),'AES-GCM',false,['encrypt','decrypt'])
  let saved=[]
  if(!create){
    const record=JSON.parse(localStorage.getItem(id))
    if(!record) throw Error('No matching profile in this browser.')
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(record.iv)},key,
      Uint8Array.from(atob(record.data),c=>c.charCodeAt(0)))
    saved=JSON.parse(new TextDecoder().decode(plain))
    if(games.length&&!confirm('Replace guest reviews with saved history? Export first to keep them.'))return
  }
  profile={id,key}
  if(create){
    try{await save(games)}catch(e){profile=null;throw e}
    download('coach-'+token.id.slice(0,8)+'.key',token)
  }else{games=saved;render();$('pgn').value=''}
  $('identity').textContent='Profile '+token.id.slice(0,8)
  $('create').hidden=$('login').hidden=true
  $('logout').hidden=false
  $('privacy').textContent='Encrypted on this browser. Anyone with your login key and browser data can read your reviews. JSON exports are unencrypted.'
  status(create?'Keep your downloaded .key file for login.':'Logged in.')
}
$('create').onclick=()=>busy(()=>unlock({id:crypto.randomUUID(),k:[...crypto.getRandomValues(new Uint8Array(32))]},true))
$('login').onclick=()=>$('key').click()
$('logout').onclick=()=>{controller?.abort();$('pgn').value='';location.reload()}
$('pick').onclick=()=>$('file').click()
for(const id of ['file','key']) $(id).onchange=()=>busy(async()=>{
  const f=$(id).files[0]
  $(id).value=''
  if(!f)return
  const text=await f.text()
  if(id==='key')return unlock(JSON.parse(text),false)
  if(!text.trimStart().startsWith('{')){
    $('pgn').value=text
    return status('PGN loaded. Choose depth and analyze.')
  }
  const imported=JSON.parse(text).games
  if(!Array.isArray(imported)||!imported.length)throw Error('Expected a skill game report.')
  for(const g of imported){
    if(!g?.headers || !Array.isArray(g.moves)||!g.moves.length)throw Error('Invalid game report.')
    for(const m of g.moves){
      if(!m?.after|| typeof m.fen_before!=='string'||!Number.isFinite(m.ranking_loss))throw Error('Invalid move report.')
      new Chess(m.fen_before)
    }
  }
  await save([...imported,...games])
})
$('demo').onclick=()=>{$('pgn').value='[White "Ada"]\n[Black "Max"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0'}
$('run').onclick=()=>busy(async signal=>{
  status('Starting Stockfish…')
  $('cancel').hidden=false
  const game=await analyze($('pgn').value,$('depth').value,(i,n)=>status('Analyzing move '+i+' of '+n),signal)
  await save([game,...games])
})
$('cancel').onclick=()=>controller?.abort()
$('history').onchange=e=>render(e.target.selectedIndex)
$('prev').onclick=()=>selectMove(cursor-1)
$('next').onclick=()=>selectMove(cursor+1)
$('worst').onclick=()=>{
  const list=games[index].moves
  selectMove(list.reduce((best,m,i)=>m.ranking_loss>list[best].ranking_loss?i:best,0))
}
$('export').onclick=()=>download('review.json',{games:[games[index]],processed_games:1})
$('remove').onclick=()=>busy(async()=>{if(confirm('Delete this review?'))await save(games.filter((_,i)=>i!==index))})
render()
