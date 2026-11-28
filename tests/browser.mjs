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
 for(const [name,width,height] of [['desktop',1440,900],['mobile',390,844]]){
  const ctx=await browser.newContext({viewport:{width,height},acceptDownloads:true});const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.getByRole('heading',{name:'What shall we explore?'}).waitFor();await page.screenshot({path:'browser-evidence/'+name+'-home.png'});
  assert.equal(await page.getByRole('complementary').count(),0);
  await page.getByRole('button',{name:'Try without a key'}).click();assert.equal(await page.getByLabel('Message',{exact:true}).inputValue(),'calc: (12+8)*1.5');
  await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText('30',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Desk',exact:true}).click();await page.getByRole('button',{name:'New agent',exact:true}).click();await page.locator('#agent-name').fill('Evidence reviewer');
  await page.getByRole('button',{name:'Memory',exact:true}).click();await page.getByPlaceholder('Add to the ledger').fill('Evidence first');await page.getByRole('button',{name:'Add',exact:true}).click();await page.getByText('Evidence first',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Export',exact:true}).click();const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Download agent.json'}).click();const exported=JSON.parse(await readFile(await (await dl).path(),'utf8'));assert.equal(exported.name,'Evidence reviewer');
  await page.getByRole('button',{name:'Model',exact:true}).click();await page.locator('#preset').selectOption('openai');await page.locator('#key').fill('fixture-primary-key');
  await page.getByRole('button',{name:'Add model',exact:false}).click();const profile=page.locator('.aix-profile').first();await profile.locator('select').first().selectOption('Anthropic');await profile.getByLabel('API key',{exact:true}).fill('fixture-secondary-key');await profile.getByLabel('Include in parallel').check();
  await page.getByLabel('Tavily API key',{exact:true}).fill('fixture-search-key');await page.getByLabel('Search enabled',{exact:true}).check();
  assert(!(await page.evaluate(()=>JSON.stringify(localStorage)+JSON.stringify(sessionStorage))).includes('fixture-'));
  await page.screenshot({path:'browser-evidence/'+name+'-models.png'});
  await page.getByRole('button',{name:'Close',exact:false}).click();
  let primary=0,secondary=0,searches=0;
  await page.route('https://api.openai.com/v1/chat/completions',async route=>{
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
   primary++;assert.equal(route.request().headers()['authorization'],'Bearer fixture-primary-key');const b=route.request().postDataJSON();const parts=b.messages.at(-1).content;assert(parts.some(x=>x.type==='image_url'));const txt=parts.filter(x=>x.type==='text').map(x=>x.text).join(' ');assert.match(txt,/JSON evidence/);assert.match(txt,/Markdown evidence/);assert.match(txt,/CSV evidence/);assert.match(txt,/PDF evidence phrase/);assert.match(txt,/Web evidence/);
   return route.fulfill({status:200,headers:cors,json:{choices:[{message:{content:JSON.stringify({say:'Primary verified response',add:[{kind:'note',text:'Primary memory entry'}]})}}]}})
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
  await page.locator('input[type=file]').setInputFiles([
   {name:'notes.json',mimeType:'application/json',buffer:Buffer.from('{"value":"JSON evidence"}')},
   {name:'notes.md',mimeType:'text/markdown',buffer:Buffer.from('# Markdown evidence')},
   {name:'table.csv',mimeType:'text/csv',buffer:Buffer.from('field,value\nid,CSV evidence')},
   {name:'document.pdf',mimeType:'application/pdf',buffer:pdfFixture()},
   {name:'image.png',mimeType:'image/png',buffer:png}
  ]);
  try{await page.getByAltText('image.png',{exact:true}).waitFor({timeout:20000});await page.getByText(/document\.pdf · /).waitFor({timeout:15000})}catch(e){console.error('Attachment diagnostics:',await page.locator('.aix-composer').innerText());await page.screenshot({path:'browser-evidence/'+name+'-attachment-failure.png'});throw e}
  await page.getByLabel('Message',{exact:true}).fill('Review these sources.');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText(/Primary verified response/).waitFor({timeout:25000});await page.getByText(/Secondary verified response/).waitFor();
  assert.equal(primary,1);assert.equal(secondary,1);assert.equal(searches,5);await page.getByText('Research sources and retrieval status',{exact:true}).click();await page.getByRole('link',{name:'https://example.com/test'}).waitFor();
  await page.screenshot({path:'browser-evidence/'+name+'-session.png'});
  await page.reload();await page.getByText(/Primary verified response/).waitFor();await page.getByRole('button',{name:'Desk',exact:true}).click();await page.getByRole('button',{name:'Model',exact:true}).click();assert.equal(await page.locator('#key').inputValue(),'');assert.equal(await page.locator('.aix-profile').getByLabel('API key',{exact:true}).inputValue(),'');assert.equal(await page.getByLabel('Tavily API key',{exact:true}).inputValue(),'');await page.getByRole('button',{name:'Memory',exact:true}).click();await page.getByText('Primary memory entry',{exact:true}).waitFor();assert.deepEqual(errors,[]);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await ctx.close();console.log(name+': minimal UI, PDF/image/text upload, parallel providers, research, ledger, export, and credential isolation PASS');
 }
}finally{await browser.close();await new Promise(r=>server.close(r))}
