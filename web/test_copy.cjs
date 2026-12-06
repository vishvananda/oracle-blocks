/* Typed copy editing and named grants. */
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {checkNamedDocuments}=require('./check-named-documents.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
let browser;
(async()=>{
 const target=process.argv[2]||require('node:path').join(__dirname,'../build/index.html');
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(/^https?:/.test(target)?target:pathToFileURL(path.resolve(target)).href,{timeout:120000});
 await page.waitForFunction(()=>window.cardBlocks?.valid(),null,{timeout:120000});
 const code='Card{name:"Typed copies",properties:{card_types:[Instant]},abilities:[Spell{targets:[Target{name:victim,select:Creature}],do:[size=BindValue{value:4},CreateTokens{players:You,tokens:[{amount:1,words:CreatingEffect,recipe:Copy{object:Target{slot:victim,index:0},exceptions:[SetPowerToughness{power:3,toughness:BoundValue(size)},AddAbilities([Keyword(Haste)])]}}]}]}]}';
 await page.evaluate(async code=>{const d=window.cardBlocks,r=await d.parseCode(code);if(!r.valid)throw Error(r.error);d.loadIR(d.parseExact(r.ir),false,d.parseExact(r.document));},code);
 await page.waitForFunction(()=>window.cardBlocks.valid()&&window.cardBlocks.generated().faces[0].name==='Typed copies');
 await page.evaluate(()=>{const d=window.cardBlocks,b=d.workspace.getAllBlocks(false).find(b=>b.state.ty.named==='CopyException'&&b.state.variant==='SetPowerToughness'),p=b.getInputTargetBlock('F_power');if(!p.isShadow())throw Error('Copy amount did not receive a literal socket');p.setFieldValue('5','_VALUE');});
 await page.waitForFunction(()=>window.cardBlocks.valid()&&window.cardBlocks.workspace.getAllBlocks(false).some(b=>b.state.ty.named==='CopyException'&&b.getInputTargetBlock('F_power')?.getFieldValue('_VALUE')==='5'));
 // Toolbox exceptions have the same typed statement connection as list items.
 await page.locator('#block-search').fill('keep name');
 const pin=await page.evaluate(()=>{const d=window.cardBlocks,b=d.workspace.getFlyout().getWorkspace().getAllBlocks(false).find(b=>b.state.ty.named==='CopyException'&&b.state.variant==='KeepName');if(!b)throw Error('Copy exception is missing from search');return {previous:!!b.previousConnection,output:!!b.outputConnection};});
 assert.deepEqual(pin,{previous:true,output:false});
 await page.locator('#block-search').fill('');
 const before=await page.evaluate(()=>window.cardBlocks.encode(window.cardBlocks.generated()));
 await page.evaluate(async()=>{const d=window.cardBlocks,p=d.bindings.ports(d.workspace.getTopBlocks(false)[0]).find(p=>p.definition&&d.bindings.metadata(p)?.name==='size');await d.bindings.rename(d.bindings.metadata(p).key,'copy_size');});
 await page.waitForFunction(()=>window.cardBlocks.valid()&&window.cardBlocks.bindings.document().bindings.some(b=>b.name==='copy_size'));
 assert.equal(await page.evaluate(()=>window.cardBlocks.encode(window.cardBlocks.generated())),before);
 const formatted=await page.evaluate(async()=>{const d=window.cardBlocks,r=await d.formatDocument(d.encode(d.bindings.document()));if(!r.valid)throw Error(r.error);return r.code;});
 assert.match(formatted,/SetPowerToughness/);assert.match(formatted,/BoundValue\(copy_size\)/);assert.doesNotMatch(formatted,/TokenCopyEffects|CopyEffects|family:/);
 const wrong=code.replace('size=BindValue{value:4}','size=DrawCards{players:You,amount:1}').replace('SetPowerToughness{power:3,toughness:BoundValue(size)}','Colors{mode:Set,colors:ManaFrom(size)}');
 const rejected=await page.evaluate(code=>window.cardBlocks.parseCode(code),wrong);assert.equal(rejected.valid,false);assert.match(rejected.error,/produced mana/);
 await checkNamedDocuments(page,'copy');
 assert.deepEqual(errors,[]);await browser.close();
})().catch(async e=>{console.error(e);if(browser)await browser.close();process.exitCode=1;});
