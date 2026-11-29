/* Literal section navigation; never generates treatment or clinical recommendations. */
(function(root){
 const names=['Indicações','Resultados de eficácia','Características farmacológicas','Contraindicações','Advertências e precauções','Interações medicamentosas','Cuidados de armazenamento','Posologia e modo de usar','Reações adversas','Superdose'];
 const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
 function split(text){if(typeof text!=='string'||text.length>400000)throw Error('Texto fora do limite.');const lines=text.replace(/\r\n?/g,'\n').split('\n'),marks=[];for(let i=0;i<lines.length;i++){const m=norm(lines[i]).match(/^(10|[1-9])\s*[.\-–)]\s*(.+)$/);if(m&&m[2]===norm(names[Number(m[1])-1]))marks.push({number:Number(m[1]),line:i});}if(marks.length!==10||marks.some((m,i)=>m.number!==i+1))throw Error('Estrutura profissional não identificada sem ambiguidade. Consulte o PDF integral.');return marks.map((m,i)=>({number:m.number,title:names[i],text:lines.slice(m.line+1,marks[i+1]?.line??lines.length).join('\n').trim()}));}
 root.FarmaBulaSections={split};if(typeof module!=='undefined')module.exports=root.FarmaBulaSections;
})(typeof globalThis!=='undefined'?globalThis:this);
