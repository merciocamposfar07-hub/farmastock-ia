const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync('public/'+p,'utf8');
const css=read('theme.css'),html=read('central.html'),m=JSON.parse(read('manifest.webmanifest'));
assert.equal(html,read('index.html'));const embedded=html.match(/rel="apple-touch-icon" sizes="180x180" href="data:image\/png;base64,([^"]+)"/);assert(embedded);assert.deepEqual(Buffer.from(embedded[1],'base64'),fs.readFileSync('public/farmastock-touch-180-v6.png'));assert(html.includes('/theme.css?v=visual-r34'));assert(html.includes('revisão 34'));
assert(m.icons.some(i=>i.src==='/farmastock-oficial-ios-v5.png'&&i.sizes==='512x512'));assert(html.includes('rel="apple-touch-icon-precomposed"'));assert.equal(m.start_url,'/?app=farmastock-ia');assert.deepEqual(m,JSON.parse(read('manifest-farmastock-ios-v6.webmanifest')));assert(m.icons.some(i=>i.src==='/farmastock-touch-180-v6.png'&&i.sizes==='180x180'));const landing=read('instalar-farmastock-ios.html');assert(!landing.includes('<script src='));assert(!landing.includes('serviceWorker.register'));assert(landing.includes('location.replace'));assert(landing.includes(embedded[0]));
assert(css.includes('flex-direction:column;align-items:stretch;gap:12px'));assert(css.includes('#view form>#pin+button.wide{display:block;width:100%;min-width:0;min-height:52px;margin:4px 0 0'));
assert(read('central.js').includes('id="pin"'));assert(read('sw.js').includes('ios-18-pin-r7'));
console.log('PIN r7: espaçamento e metadados iOS v4 verificados no código.');
