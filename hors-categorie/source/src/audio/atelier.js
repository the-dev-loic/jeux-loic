// Worker : fabrique les sons hors du fil principal, pour ne jamais faire tousser l'image.
import { fabrique } from './banque.js';
onmessage = ({ data: cle }) => { let son = null; try { son = fabrique(cle); } catch (e) { console.warn('son', cle, e); } const X = son ? (Array.isArray(son.x) ? son.x : [son.x]) : []; postMessage({ cle, son }, X.map((x) => x.buffer)); };
