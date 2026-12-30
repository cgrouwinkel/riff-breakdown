import { load, truth, match, COMP } from './lib.mjs'; import * as S from '../public/js/sound.js';
let P=0,G=0,W=0; for (const n of COMP) { const d=load(n), got=S.listen(d,40), m=match(got,truth(n),0.06); P+=m.pairs.length;G+=got.length;W+=truth(n).length;} console.log('chords p',(P/G*100).toFixed(0),'r',(P/W*100).toFixed(0));
