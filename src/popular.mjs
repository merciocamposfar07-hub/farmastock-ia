import {meta,records,elenco} from './popular-data.mjs';
export {meta,elenco};
export const validGTIN=code=>typeof code==='string'&&/^(?:\d{8}|\d{12,14})$/.test(code)&&(10-code.slice(0,-1).split('').reverse().reduce((s,x,i)=>s+Number(x)*(i%2?1:3),0)%10)%10===Number(code.at(-1));
const byCode=new Map(records.map(r=>[r.code,r]));
// An active administrator-reviewed complete release supersedes the bundled snapshot.
// No inference by product name. Invalid printed codes are evidence for manual review only.
export function bundledLookup(code){const r=byCode.get(code);return r?{...r,listed:r.valid,reviewRequired:!r.valid,source:meta.source,version:meta.version}:null;}
export function eligibility(code,fallback,listed,active){if(listed)return 'yes';if(typeof code==='string'&&code.length===14&&code[0]!=='0')return 'unknown';if(typeof code==='string'&&code.length===14&&code[0]==='0')code=code.slice(1);if(!active&&bundledLookup(code)?.listed)return 'yes';if(!active&&bundledLookup(code)?.reviewRequired)return fallback==='no'?'no':'unknown';if(validGTIN(code)){if(fallback==='yes')return 'unknown';if(fallback==='unknown')return 'unknown';}return fallback==='yes'?'unknown':fallback;}
export function catalogSummary(active){return {active:active||null,bundled:meta,elenco,exceptions:records.filter(r=>!r.valid)};}
