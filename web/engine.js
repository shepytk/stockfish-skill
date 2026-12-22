import {Chess} from './chess.js'

export async function analyze(pgn, depth, progress, signal) {
  const game = new Chess()
  game.loadPgn(pgn.trim())
  const headers = game.getHeaders(), history = game.history({verbose:true})
  if (!history.length || !['1-0','0-1','1/2-1/2'].includes(headers.Result)
      || !/^(standard|chess)$/i.test(headers.Variant || 'standard'))
    throw Error('Use one completed standard game with a result.')
  const worker = new Worker('./stockfish-17.1-lite-single-03e3232.js')
  function request(commands, end) {
    return new Promise((resolve,reject)=>{
      let score
      const fail = ()=>reject(Error('Engine unavailable. Reload and retry.'))
      const timer = setTimeout(fail,90000)
      signal.onabort = fail
      worker.onerror = fail
      worker.onmessage = ({data})=>{
        const m = data.match(/score (cp|mate) (-?\d+).*? pv (.+)/)
        if(m) score = m
        if(data.startsWith(end)){
          clearTimeout(timer)
          resolve(score)
        }
      }
      commands.forEach(c=>worker.postMessage(c))
    })
  }
  const start = history[0].before
  const played = []
  async function evaluate(fen) {
    const b = new Chess(fen), sign = b.turn()==='w'?1:-1
    const result = (white_cp,white_mate=null,white_mate_sign=null,line='')=>
      ({score:{white_cp,white_mate,white_mate_sign},line,
        value:white_cp ?? white_mate_sign*(10000-Math.abs(white_mate))})
    if(b.isCheckmate()) return result(null,0,-sign)
    if(b.isDraw() || played.length===history.length && game.isThreefoldRepetition()) return result(0)
    const position = 'position fen '+start+(played.length?' moves '+played.join(' '):'')
    const m = await request([position,'go depth '+depth],'bestmove')
    if(!m) throw Error('No engine score returned.')
    const line = m[3].trim().split(/\s+/).slice(0,10).map(move=>b.move(move).san).join(' ')
    const n = sign*Number(m[2])
    return m[1]==='cp'?result(n,null,null,line):result(null,n,Math.sign(n),line)
  }
  try {
    await request(['uci'],'uciok')
    await request(['isready'],'readyok')
    let a = await evaluate(start)
    const moves=[]
    for(const move of history){
      played.push(move.lan)
      const b = await evaluate(move.after), white = move.color==='w'
      const loss = Math.max(0,(a.value-b.value)*(white?1:-1))
      const mate = a.score.white_cp===null || b.score.white_cp===null
      moves.push({ply:played.length,side:white?'white':'black',move:move.san,
        fen_before:move.before,before:a.score,after:b.score,best_line:a.line,
        ranking_loss:loss,centipawn_loss:mate?null:loss,mate_transition:mate})
      progress(played.length,history.length)
      a=b
    }
    const numeric = moves.filter(m=>!m.mate_transition)
    return {headers,moves,depth,analyzed_plies:moves.length,numeric_loss_plies:numeric.length,
      mean_centipawn_loss:numeric.length?numeric.reduce((s,m)=>s+m.centipawn_loss,0)/numeric.length:null}
  } finally {worker.terminate()}
}
