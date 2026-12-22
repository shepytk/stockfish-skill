import {Chess} from './chess.js'

const names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'}
const value={p:1,n:3,b:3,r:5,q:9,k:0}
const sideName=s=>s==='black'?'Black':'White'
const opposite=s=>s==='white'?'Black':'White'
const validScore=s=>s && (Number.isFinite(s.white_cp) || (Number.isFinite(s.white_mate) && [1,-1].includes(s.white_mate_sign)))
export function evaluation(s){
  if(!validScore(s))return 'Not available'
  if(s.white_cp==null)return (s.white_mate_sign>0?'White':'Black')+(s.white_mate===0?' has checkmated':' has mate in '+Math.abs(s.white_mate))
  const n=s.white_cp/100
  return Math.abs(n)<.2?'Approximately equal ('+n.toFixed(2)+')':(n>0?'White':'Black')+' '+Math.abs(n).toFixed(2)
}
const advantage=(s,side)=>validScore(s)?(s.white_cp??s.white_mate_sign*10000)*(side==='white'?1:-1):null
export const moveLabel=m=>Math.ceil(m.ply/2)+(m.side==='white'?'. ':'… ')+m.move
function bestSAN(line){
  return typeof line==='string'?line.trim().replace(/^\d+\.(?:\.\.)?\s*/,'').split(/\s+/)[0]:''
}
function inspect(fen,san){
  if(!san)return null
  try{
    const b=new Chess(fen),m=b.move(san)
    if(!m)return null
    const details=[]
    if(m.san.startsWith('O-O'))details.push('castles '+(m.san.startsWith('O-O-O')?'queenside':'kingside')+', moving the king and activating a rook')
    else{
      if(m.captured)details.push('captures '+(m.captured==='p'?'a pawn':'the '+names[m.captured])+' on '+m.to)
      if(m.promotion)details.push('promotes to a '+names[m.promotion])
      if(b.isCheckmate())details.push('delivers checkmate')
      else if(b.isCheck())details.push('gives check')
      const targets=b.board().flat().filter(p=>p && p.color!==m.color && ['n','b','r','q','k'].includes(p.type) &&
        b.attackers(p.square,m.color).includes(m.to))
      if(!b.isCheckmate() && targets.length>=2)details.push('attacks '+targets.map(p=>'the '+names[p.type]+' on '+p.square).join(' and ')+' (a double attack; check whether the targets can escape)')
      if(m.piece==='p' && ['d4','d5','e4','e5','c4','c5'].includes(m.to))details.push('challenges central space')
      if(!m.captured && !m.promotion && ['n','b'].includes(m.piece) && ['1','8'].includes(m.from[1]))details.push('develops a '+names[m.piece]+' from its starting rank')
    }
    const balance=b.board().flat().reduce((sum,p)=>sum+(p?value[p.type]*(p.color==='w'?1:-1):0),0)
    return {details,checkmate:b.isCheckmate(),balance}
  }catch{return null}
}
function classify(m){
  const before=advantage(m.before,m.side),after=advantage(m.after,m.side)
  const loss=m.centipawn_loss
  if(m.after?.white_mate===0 && after>0)return 'Checkmate'
  if(before===null||after===null)return 'Engine review'
  if(before===10000 && after!==10000)return after>=300?'Missed forced mate':'Lost forced mate'
  if(after===-10000 && before!==-10000)return 'Allows forced mate'
  if(after===10000 && before!==10000)return 'Forced mate found'
  if(Number.isFinite(loss)){
    if(loss>=250)return after>=300?'Missed stronger win':'Blunder'
    if(loss>=100)return 'Mistake'
    if(loss>=50)return 'Inaccuracy'
    if(loss<=25)return 'Strong / accurate'
  }
  return 'Playable'
}
export function moveComment(m){
  const grade=classify(m), best=bestSAN(m.best_line), played=inspect(m.fen_before,m.move), alternative=inspect(m.fen_before,best)
  const own=sideName(m.side)
  const lines=[]
  if(played?.details.length)lines.push(own+' '+played.details.join('; ')+'.')
  if(validScore(m.before)&&validScore(m.after))lines.push('Evaluation: '+evaluation(m.before)+' → '+evaluation(m.after)+'.')
  if(Number.isFinite(m.centipawn_loss))lines.push('Engine loss for '+own+': '+Math.round(m.centipawn_loss)+' cp.')
  if(best && best!==m.move && grade!=='Checkmate'){
    lines.push('Stockfish prefers '+best+(alternative?.details.length?' — it '+alternative.details.join('; '):'')+'.')
    if(m.best_line)lines.push('Suggested continuation: '+m.best_line+'.')
  }else if(best===m.move)lines.push('This is Stockfish’s preferred move.')
  if(played && played.balance!==0)lines.push('Material after the move: '+(played.balance>0?'White':'Black')+' ahead by '+Math.abs(played.balance)+' pawn-equivalent points (standard piece values).')
  let lesson='Compare the position with the engine continuation and identify what changes.'
  if(/mate/i.test(grade))lesson='Calculate forcing checks first and verify every legal reply.'
  else if(alternative?.details.some(d=>d.includes('double attack')))lesson='Look for forks and double attacks before committing to a move.'
  else if(/Blunder|Mistake|Missed|Inaccuracy/.test(grade))lesson='Before moving, check the opponent’s checks, captures and threats; compare the best alternative.'
  else if(played?.details.some(d=>d.includes('central')))lesson='Consider how the central pawn move changes space, lines and piece activity.'
  return {grade,lines,lesson}
}
export function gameComment(game){
  const rows=game.moves||[], h=game.headers||{}
  const counts=['white','black'].map(side=>{
    const moves=rows.filter(m=>m.side===side), numeric=moves.filter(m=>Number.isFinite(m.centipawn_loss))
    return {side, count:moves.length, average:numeric.length?numeric.reduce((s,m)=>s+m.centipawn_loss,0)/numeric.length:null,
      serious:moves.filter(m=>['Blunder','Lost forced mate','Allows forced mate','Missed stronger win'].includes(classify(m))).length}
  }).filter(c=>c.count)
  const complete=rows.every((m,i)=>m.ply===i+1) && counts.length===2
  const last=rows.at(-1), first=rows[0]
  const overview=[]
  if(game.engine?.name)overview.push(game.engine.name+(game.depth?' · depth '+game.depth:'')+'.')
  else if(game.depth)overview.push('Browser Stockfish · depth '+game.depth+'.')
  if(h.Opening)overview.push('Opening: '+h.Opening+'.')
  if(first&&validScore(first.before)&&last&&validScore(last.after))overview.push((complete?'Analyzed game':'Available moves')+' evaluation: '+evaluation(first.before)+' → '+evaluation(last.after)+'.')
  if(h.Result)overview.push('Recorded result: '+h.Result+(h.Termination?' ('+h.Termination+')':'')+'.')
  if(complete && last && validScore(last.after) && ['1-0','0-1'].includes(h.Result)){
    const winner=h.Result==='1-0'?'white':'black'
    if(advantage(last.after,winner)<-300)overview.push('The recorded winner was behind in the last analyzed position. Result and board evaluation are different.')
  }
  if(!complete)overview.push('Partial or single-player report: conclusions apply only to imported moves.')
  const ranked=rows.map((m,i)=>({m,i,grade:classify(m)})).filter(({m,grade})=>Number.isFinite(m.ranking_loss) && (m.ranking_loss>=100||['Lost forced mate','Allows forced mate','Missed forced mate'].includes(grade))).sort((a,b)=>b.m.ranking_loss-a.m.ranking_loss)
  const key=ranked.slice(0,5).sort((a,b)=>a.i-b.i)
  if(!key.length && rows.length)overview.push('No large evaluation losses were detected at this search depth.')
  const lessons=counts.map(c=>{
    const worst=ranked.find(r=>r.m.side===c.side)
    return {side:c.side,text:worst?moveLabel(worst.m)+': '+moveComment(worst.m).lesson:'Review accurate moves and their engine continuations to reinforce decision-making.'}
  })
  return {counts,overview,key,lessons}
}
