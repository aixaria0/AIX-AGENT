import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {resolve, extname} from 'node:path';
import {chromium} from 'playwright';

const root=resolve('dist');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer(async (req,res)=>{
  try {
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(!pathname.startsWith('/AIX-AGENT/')) throw Error();
    const relative=pathname.slice('/AIX-AGENT/'.length)||'index.html';
    const file=resolve(root,relative);
    if(!file.startsWith(root+'/')) throw Error();
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});
    res.end(await readFile(file));
  } catch {res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/AIX-AGENT/';
await mkdir('browser-evidence',{recursive:true});
const browser=await chromium.launch({headless:true});
try {
  for(const [name,width,height] of [['desktop',1440,900],['mobile',390,844]]) {
    const context=await browser.newContext({viewport:{width,height},acceptDownloads:true});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.getByText('Intelligence, on your terms.',{exact:true}).waitFor();
    await page.screenshot({path:'browser-evidence/'+name+'-home.png'});
    assert.equal(await page.getByRole('complementary',{name:'Agent navigation'}).isVisible(),name==='desktop');
    assert.equal(await page.getByRole('complementary',{name:'Live context'}).isVisible(),name==='desktop');
    assert.equal(await page.getByRole('button',{name:'Open context'}).isVisible(),name==='mobile');
    await page.getByRole('button',{name:'Try without a key'}).click();
    assert.equal(await page.getByLabel('Message',{exact:true}).inputValue(),'calc: (12+8)*1.5');
    await page.getByLabel('Message',{exact:true}).fill('calc: (12+8)*1.5');
    await page.getByRole('button',{name:'Send',exact:true}).click();
    await page.getByText('30',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Desk',exact:true}).click();
    await page.getByRole('button',{name:'New agent',exact:true}).click();
    await page.locator('#agent-name').fill('Evidence reviewer');
    await page.locator('#key').fill('browser-fixture-key');
    await page.getByPlaceholder('Add to the ledger').fill('Evidence first');
    await page.getByRole('button',{name:'Add',exact:true}).click();
    await page.getByText('Evidence first',{exact:true}).waitFor();
    const downloadPromise=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download agent.json'}).click();
    const download=await downloadPromise;
    const exported=JSON.parse(await readFile(await download.path(),'utf8'));
    assert.equal(exported.name,'Evidence reviewer');
    assert(!JSON.stringify(exported).includes('browser-fixture-key'));
    assert(!(await page.evaluate(()=>JSON.stringify(localStorage)+JSON.stringify(sessionStorage))).includes('browser-fixture-key'));
    await page.screenshot({path:'browser-evidence/'+name+'-desk.png'});
    await page.getByRole('button',{name:'Close',exact:true}).click();
    await page.route('https://api.deepseek.com/v1/chat/completions',async route=>{
      if(route.request().method()==='OPTIONS') return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'}});
      assert.equal(route.request().method(),'POST');
      await route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},json:{choices:[{message:{content:JSON.stringify({say:'Verified mock reply',add:[{kind:'note',text:'Mock provider answered'}],concepts:[{name:'Evidence',kind:'idea',note:'Test concept'}]})}}]}});
    });
    await page.getByLabel('Message',{exact:true}).fill('Review the design.');
    await page.getByRole('button',{name:'Send',exact:true}).click();
    await page.getByText('Verified mock reply',{exact:true}).waitFor({timeout:15000});
    if(name==='desktop') await page.getByRole('complementary',{name:'Live context'}).getByText('Mock provider answered',{exact:true}).waitFor();
    await page.screenshot({path:'browser-evidence/'+name+'-session.png'});
    await page.reload();
    await page.getByText('Verified mock reply',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Desk',exact:true}).click();
    assert.equal(await page.locator('#key').inputValue(),'');
    await page.getByText('Mock provider answered',{exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await context.close();
    console.log(name+': browser UI, keyless calculator, agent creation, ledger, export, mocked chat, reload and key isolation PASS');
  }
} finally {await browser.close();await new Promise(r=>server.close(r));}
