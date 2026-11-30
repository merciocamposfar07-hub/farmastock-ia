const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync('public/'+p,'utf8');
const css=read('theme.css'),html=read('central.html'),m=JSON.parse(read('manifest.webmanifest'));
assert.equal(html,read('index.html'));assert(html.includes('sizes="180x180" href="/apple-touch-icon-v4.png"'));assert(html.includes('/theme.css?v=clinical-r8'));
assert(m.icons.some(i=>i.src==='/apple-touch-icon-v4.png'&&i.sizes==='180x180'));assert(m.icons.some(i=>i.src==='/farmastock-install-512-v4.png'));
assert(css.includes('flex-direction:column;align-items:stretch;gap:12px'));assert(css.includes('#view form>#pin+button.wide{display:block;width:100%;min-width:0;min-height:52px;margin:4px 0 0'));
assert(read('central.js').includes('id="pin"'));assert(read('sw.js').includes('ios-18-pin-r7'));
console.log('PIN r7: espaçamento e metadados iOS v4 verificados no código.');
