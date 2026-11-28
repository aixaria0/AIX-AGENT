import assert from 'node:assert/strict';
import {test} from 'node:test';
import {emptyStore, parseReply, applyLedger, applyMind, chatCompletionsUrl, isDirectBase} from './portable.ts';
import {completeAgent} from './agent-chat.ts';
test('default connection uses a user-owned model',()=>{
  const store=emptyStore();
  assert.equal(store.link,'yours');
  assert.equal(store.preset,'deepseek');
  assert.equal(store.rememberKey,false);
});
test('structured reply updates ledger and concept memory',()=>{
  const parsed=parseReply(JSON.stringify({say:'Review',add:[{kind:'decision',text:'Ship only after tests'}],concepts:[{name:'Tests',kind:'thing',note:'Gate'}],links:[]}));
  assert.equal(parsed.say,'Review');
  assert.equal(applyLedger([],parsed.add,parsed.resolve)[0].text,'Ship only after tests');
  assert.equal(applyMind([],[],parsed.concepts,parsed.links).concepts[0].name,'Tests');
});
test('restricts endpoint protocol and loopback',()=>{
  assert.equal(chatCompletionsUrl('https://api.example.com/v1'),'https://api.example.com/v1/chat/completions');
  assert.equal(chatCompletionsUrl('http://api.example.com/v1'),null);
  assert.equal(isDirectBase('http://127.0.0.1:11434/v1'),true);
  assert.equal(isDirectBase('http://192.168.1.2/v1'),false);
});
test('model call and deterministic tool follow-up (mock transport)',async()=>{
  const original=globalThis.fetch;let calls=0;
  globalThis.fetch=async (_url,init)=>{
    calls++;
    const body=JSON.parse(String(init?.body));
    assert.equal(init?.redirect,'error');
    assert.equal(init?.credentials,'omit');
    if(calls===2) assert.match(body.messages.at(-1).content,/calc: 20/);
    const content=calls===1?JSON.stringify({say:'Calculating',need:[{tool:'calc',input:'(2+3)*4'}]}):JSON.stringify({say:'20',need:[]});
    return new Response(JSON.stringify({choices:[{message:{content}}]}),{status:200});
  };
  try {
    const result=await completeAgent({data:{link:'yours',baseUrl:'https://api.example.com/v1',model:'test',apiKey:'test-key-not-real',temperature:0.5,system:'test',search:false,messages:[{role:'user',content:'Compute something'}]}});
    assert.equal(result.ok,true);
    if(result.ok) assert.equal(parseReply(result.content).say,'20');
    assert.equal(calls,2);
  } finally {globalThis.fetch=original;}
});
