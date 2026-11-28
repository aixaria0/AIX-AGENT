import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('dist');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;if(!pathname.startsWith('/AIX-AGENT/'))throw Error();const file=resolve(root,pathname.slice('/AIX-AGENT/'.length)||'index.html');if(!file.startsWith(root+'/'))throw Error();const data=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/AIX-AGENT/';
await mkdir('browser-evidence',{recursive:true});
const browser=await chromium.launch({headless:true});
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,x-api-key,anthropic-version,anthropic-dangerous-direct-browser-access,x-goog-api-key','Access-Control-Allow-Methods':'POST,GET,OPTIONS'};
function pdfFixture(){
 const stream='BT /F1 18 Tf 50 720 Td (PDF evidence phrase) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'];
 let data='%PDF-1.4\n';const offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(data.length);data+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n'}
 const start=data.length;data+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';return Buffer.from(data);
}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAADAAAAAgCAIAAADbtmxLAAAAPklEQVR4nO3OMQHAIADAMEDh5CARWfv39GRHoiDz2Wf8ybod+BIqQkWoCBWhIlSEilARKkJFqAgVoSJUhMoLpkoB0K4MVMYAAAAASUVORK5CYII=','base64');
try{
 for(const [name,width,height] of [['desktop',1440,900],['tablet',820,1180],['mobile',390,844]]){
  const ctx=await browser.newContext({viewport:{width,height},acceptDownloads:true});const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(/https:\/\/(openrouter\.ai|api\.nano-gpt\.com|integrate\.api\.nvidia\.com|api\.openai\.com|api\.anthropic\.com)\/.*\/models(?:\?.*)?$/,async route=>{
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
   const host=new URL(route.request().url()).hostname;
   const rows=host==='openrouter.ai'?[{id:'test/free',name:'Free test',pricing:{prompt:'0',completion:'0'},architecture:{input_modalities:['text'],output_modalities:['text']}},{id:'test/paid',name:'Paid test',pricing:{prompt:'0.000001',completion:'0.000003'},architecture:{input_modalities:['text','image'],output_modalities:['text']}},...Array.from({length:300},(_,i)=>({id:'test/model-'+i,pricing:{prompt:'0.000001',completion:'0.000003'}}))]:host==='api.nano-gpt.com'?[{id:'nano/test',pricing:{prompt:0.25,completion:1,currency:'USD',unit:'per_million_tokens'}}]:host==='integrate.api.nvidia.com'?[{id:'nvidia/test'}]:host==='api.openai.com'?[{id:'gpt-4.1-mini'}]:[{id:'claude-sonnet-4-5'}];
   return route.fulfill({status:200,headers:cors,json:{data:rows}})
  });
  await page.goto(url);await page.getByRole('heading',{name:'What shall we explore?'}).waitFor();await page.screenshot({path:'browser-evidence/'+name+'-home.png'});
  assert.equal(await page.getByRole('complementary').count(),0);
  assert.equal(await page.locator('.aix-horizon').count(),1);
  assert.equal(await page.getByRole('dialog').count(),0);
  assert.equal(await page.getByRole('button',{name:'Ledger',exact:true}).count(),1);
  await page.getByRole('button',{name:'Ledger',exact:true}).click();
  await page.getByText('Evidence ledger',{exact:true}).waitFor();
  assert.equal(await page.locator('.aix-overlay-right').count(),1);
  await page.keyboard.press('Escape');await page.getByRole('dialog',{name:'Desk'}).waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Ledger');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:'browser-evidence/'+name+'-home.png'});
  await page.getByRole('button',{name:'Try without a key'}).click();assert.equal(await page.getByLabel('Message',{exact:true}).inputValue(),'calc: (12+8)*1.5');
  await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText('30',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Desk',exact:true}).click();assert.equal(await page.locator('.aix-overlay-left').count(),1);await page.getByRole('button',{name:'New agent',exact:true}).click();await page.locator('#agent-name').fill('Evidence reviewer');
  await page.getByRole('button',{name:'Verify',exact:true}).click();await page.getByRole('button',{name:'Run deterministic check'}).click();await page.getByText(/SUPPORTED_WITHIN_SCOPE/).waitFor();await page.getByRole('button',{name:'Memory',exact:true}).click();await page.getByPlaceholder('Add to the ledger').fill('Evidence first');await page.getByRole('button',{name:'Add',exact:true}).click();await page.getByText('Evidence first',{exact:true}).waitFor();
  await page.route('https://ledger.example.org/evidence.md',route=>route.fulfill({status:200,headers:{...cors,'content-type':'text/markdown'},body:'# Ledger link proof'}));
  await page.route('https://ledger.example.org/blocked.pdf',route=>route.fulfill({status:403,headers:cors,body:'blocked'}));
  await page.locator('#ledger-upload').setInputFiles([
   {name:'ledger.json',mimeType:'application/json',buffer:Buffer.from('{"proof":"Ledger selected evidence"}')},
   {name:'private.md',mimeType:'text/markdown',buffer:Buffer.from('# Unselected private evidence')},
   {name:'ledger.txt',mimeType:'text/plain',buffer:Buffer.from('Plain evidence record')},
   {name:'ledger.pdf',mimeType:'application/pdf',buffer:pdfFixture()},
   {name:'ledger.png',mimeType:'image/png',buffer:png}
  ]);
  await page.getByText('5 record(s) saved.',{exact:true}).waitFor({timeout:25000});
  await page.getByLabel('Evidence URL',{exact:true}).fill('https://ledger.example.org/evidence.md');await page.getByRole('button',{name:'Import link'}).click();await page.getByText('Link content imported.',{exact:true}).waitFor();
  await page.getByLabel('Evidence URL',{exact:true}).fill('https://ledger.example.org/blocked.pdf');await page.getByRole('button',{name:'Import link'}).click();await page.getByText('Link saved as reference only; content not read.',{exact:true}).waitFor();
  assert.equal(await page.locator('.aix-evidence-record').count(),7);
  const pdfRecord=page.locator('.aix-evidence-record').filter({has:page.getByText('ledger.pdf',{exact:true})});
  await pdfRecord.locator('summary').click();await pdfRecord.getByText(/PDF evidence phrase/).waitFor();
  await page.screenshot({path:'browser-evidence/'+name+'-ledger.png'});
  const original=page.waitForEvent('download');await page.getByRole('button',{name:'Download ledger.json',exact:true}).click();assert.match(await readFile(await (await original).path(),'utf8'),/Ledger selected evidence/);
  await page.getByRole('button',{name:'Export',exact:true}).click();const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Download agent.json'}).click();const exported=JSON.parse(await readFile(await (await dl).path(),'utf8'));assert.equal(exported.name,'Evidence reviewer');
  await page.getByRole('button',{name:'Model',exact:true}).click();await page.locator('#preset').selectOption('openrouter');
  await page.getByText('Model catalog · 302',{exact:true}).waitFor();
  await page.getByLabel('Filter model price',{exact:true}).selectOption('free');await page.getByRole('button',{name:'Select test/free',exact:true}).click();
  assert.equal(await page.locator('#model').inputValue(),'test/free');
  await page.getByLabel('Filter model price',{exact:true}).selectOption('paid');await page.getByLabel('Search model catalog',{exact:true}).fill('test/paid');await page.getByRole('button',{name:'Select test/paid',exact:true}).click();
  assert.equal(await page.locator('#model').inputValue(),'test/paid');
  await page.getByText('$1 / $3',{exact:true}).first().waitFor();
  await page.screenshot({path:'browser-evidence/'+name+'-catalog.png'});
  await page.locator('#preset').selectOption('nvidia');await page.getByRole('button',{name:'Select nvidia/test',exact:true}).waitFor();
  await page.locator('#preset').selectOption('nanogpt');await page.getByRole('button',{name:'Select nano/test',exact:true}).waitFor();
  await page.locator('#preset').selectOption('openai');await page.locator('#key').fill('fixture-primary-key');
  await page.getByRole('button',{name:'Add model',exact:false}).click();const profile=page.locator('.aix-profile').first();await profile.locator('select').first().selectOption('Anthropic');await profile.getByLabel('API key',{exact:true}).fill('fixture-secondary-key');await profile.getByLabel('Include in parallel').check();
  await page.getByLabel('Tavily API key',{exact:true}).fill('fixture-search-key');await page.getByLabel('Search enabled',{exact:true}).check();
  assert(!(await page.evaluate(()=>JSON.stringify(localStorage)+JSON.stringify(sessionStorage))).includes('fixture-'));
  await page.screenshot({path:'browser-evidence/'+name+'-models.png'});
  await page.getByRole('button',{name:'Close',exact:false}).click();
  let primary=0,secondary=0,searches=0;
  await page.route('https://api.openai.com/v1/chat/completions',async route=>{
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
   primary++;assert.equal(route.request().headers()['authorization'],'Bearer fixture-primary-key');const b=route.request().postDataJSON();const parts=b.messages.at(-1).content;assert(parts.some(x=>x.type==='image_url'));const txt=parts.filter(x=>x.type==='text').map(x=>x.text).join(' ');assert.match(txt,/JSON evidence/);assert.match(txt,/Markdown evidence/);assert.match(txt,/CSV evidence/);assert.match(txt,/PDF evidence phrase/);assert.match(txt,/Web evidence/);assert.match(txt,/Ledger selected evidence/);assert.match(txt,/Original SHA-256/);assert.doesNotMatch(txt,/Unselected private evidence/);
   return route.fulfill({status:200,headers:cors,json:{choices:[{message:{content:JSON.stringify({say:"Primary verified response\n\n## Evidence summary\n\n| Claim | Result |\n| --- | --- |\n| Fixture | Pass |\n\n```json\n{\"verified\": true}\n```\n\n[Reference](https://example.com/test)\n\n<img src=\"https://example.com/tracking.png\">",add:[{kind:'note',text:'Primary memory entry'}]})}}]}})
  });
  await page.route('https://api.anthropic.com/v1/messages',async route=>{
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
   secondary++;assert.equal(route.request().headers()['x-api-key'],'fixture-secondary-key');const b=route.request().postDataJSON();assert(b.messages.at(-1).content.some(x=>x.type==='image'&&x.source.data));
   return route.fulfill({status:200,headers:cors,json:{content:[{type:'text',text:JSON.stringify({say:'Secondary verified response'})}]}})
  });
  await page.route(/https:\/\/(en\.wikipedia\.org|api\.crossref\.org|api\.openalex\.org|api\.github\.com|api\.tavily\.com)\//,async route=>{
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
   searches++;const h=new URL(route.request().url()).hostname;const json=h.includes('wikipedia')?{query:{search:[{title:'Knowledge',snippet:'Wiki result'}]}}:h.includes('crossref')?{message:{items:[{title:['Paper'],URL:'https://doi.org/10.1/example'}]}}:h.includes('openalex')?{results:[]}:h.includes('github')?{items:[]}:{results:[{title:'Web evidence',url:'https://example.com/test',content:'Web snippet'}]};
   return route.fulfill({status:200,headers:cors,json})
  });
  await page.locator('#message-attachment').setInputFiles([
   {name:'notes.json',mimeType:'application/json',buffer:Buffer.from('{"value":"JSON evidence"}')},
   {name:'notes.md',mimeType:'text/markdown',buffer:Buffer.from('# Markdown evidence')},
   {name:'table.csv',mimeType:'text/csv',buffer:Buffer.from('field,value\nid,CSV evidence')},
   {name:'document.pdf',mimeType:'application/pdf',buffer:pdfFixture()},
   {name:'image.png',mimeType:'image/png',buffer:png}
  ]);
  try{await page.getByAltText('image.png',{exact:true}).waitFor({timeout:20000});await page.getByText(/document\.pdf · /).waitFor({timeout:15000})}catch(e){console.error('Attachment diagnostics:',await page.locator('.aix-composer').innerText());await page.screenshot({path:'browser-evidence/'+name+'-attachment-failure.png'});throw e}
  await page.getByRole('button',{name:'Desk',exact:true}).click();await page.getByRole('button',{name:'Memory',exact:true}).click();
  const selected=page.locator('.aix-evidence-record').filter({has:page.getByText('ledger.json',{exact:true})});
  await selected.getByRole('button',{name:'Use in chat'}).click();
  await page.getByText(/ledger\.json · /).waitFor();
  await page.getByLabel('Message',{exact:true}).fill('Review these sources.');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText(/Primary verified response/).waitFor({timeout:25000});await page.getByText(/Secondary verified response/).waitFor();
  assert.equal(primary,1);assert.equal(secondary,1);assert.equal(searches,5);
  await page.getByRole('heading',{name:'Evidence summary'}).waitFor();await page.locator('.aix-answer table').waitFor();assert.match(await page.locator('.aix-answer pre').innerText(),/verified/);assert.equal(await page.locator('.aix-answer img').count(),0);assert.equal(await page.locator('.aix-agent-turn').count(),1);assert.equal(await page.getByRole('button',{name:'Copy response'}).count(),1);await ctx.grantPermissions(['clipboard-read','clipboard-write']);await page.getByRole('button',{name:'Copy response'}).click();assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/Primary verified response/);await page.getByText('Research sources and retrieval status',{exact:true}).click();await page.getByRole('link',{name:'https://example.com/test'}).waitFor();
  await page.getByText(/Run receipt · parallel/).click();await page.getByRole('button',{name:'Verify digest'}).click();await page.getByText('Digest matches',{exact:true}).waitFor();
  await page.screenshot({path:'browser-evidence/'+name+'-session.png'});
  assert.equal(await page.locator('.aix-agent-turn').evaluate(e=>getComputedStyle(e).borderTopStyle),'solid');
  assert.equal(await page.getByRole('dialog').count(),0);
  assert(await page.evaluate(()=>{const r=document.querySelector('.aix-conversation').getBoundingClientRect();return r.width<=760&&r.left>=0}));
  assert(await page.evaluate(()=>{const r=document.querySelector('.aix-composer').getBoundingClientRect();return r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth}));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.reload();await page.getByText(/Primary verified response/).waitFor();await page.getByRole('button',{name:'Desk',exact:true}).click();await page.getByRole('button',{name:'Model',exact:true}).click();assert.equal(await page.locator('#key').inputValue(),'');assert.equal(await page.locator('.aix-profile').getByLabel('API key',{exact:true}).inputValue(),'');assert.equal(await page.getByLabel('Tavily API key',{exact:true}).inputValue(),'');await page.getByRole('button',{name:'Memory',exact:true}).click();await page.getByText('Primary memory entry',{exact:true}).waitFor();await page.getByText('ledger.json',{exact:true}).waitFor();assert.equal(await page.locator('.aix-evidence-record').count(),7);
  await page.getByRole('button',{name:'Remove evidence private.md',exact:true}).click();await page.getByText('Evidence removed.',{exact:true}).waitFor();assert.equal(await page.locator('.aix-evidence-record').count(),6);
  await page.getByRole('button',{name:'Agent',exact:true}).click();await page.getByRole('button',{name:'New agent',exact:true}).click();await page.getByRole('button',{name:'Memory',exact:true}).click();await page.getByText('0/50',{exact:true}).waitFor();assert.equal(await page.locator('.aix-evidence-record').count(),0);assert.deepEqual(errors,[]);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await ctx.close();console.log(name+': minimal UI, PDF/image/text upload, parallel providers, research, ledger, export, and credential isolation PASS');
 }
}finally{await browser.close();await new Promise(r=>server.close(r))}
