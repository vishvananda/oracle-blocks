/* Current semantic names and layouts. */
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {checkNamedDocuments}=require('./check-named-documents.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');let browser;
(async()=>{
 const input=process.argv[2]||require('node:path').join(__dirname,'../build/index.html');browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(/^https?:/.test(input)?input:pathToFileURL(path.resolve(input)).href,{timeout:120000});await page.waitForFunction(()=>window.cardBlocks?.valid(),null,{timeout:120000});
 const epoch=await page.evaluate(()=>window.cardBlocks.schema.version);assert.ok(epoch>=185);
 assert.deepEqual(await page.evaluate(()=>{const t=window.cardBlocks.schema.types;return [!!t.TargetSlot,!!t.LoopBinding,!!t.Slot,!!t.Binding,t.Layout.variants.filter(v=>v.wire!=='Extension').length];}),[true,true,false,false,18]);
 const code='Card{name:"Names",properties:{card_types:[Instant]},abilities:[Spell{do:[Tap{objects:One(This),tapped:true}]}]}';
 const parsed=await page.evaluate(code=>window.cardBlocks.parseCode(code),code);assert.equal(parsed.valid,true,parsed.error);assert.equal(JSON.parse(parsed.ir).faces[0].abilities[0].args.body.instructions[0].args.operation.kind,'SetTapped');
 const formatted=await page.evaluate(ir=>window.cardBlocks.formatCode(ir),parsed.ir);assert.match(formatted.code,/SetTapped/);
 await checkNamedDocuments(page,'layouts');
 assert.deepEqual(errors,[]);await browser.close();
})().catch(async e=>{console.error(e);if(browser)await browser.close();process.exitCode=1;});
