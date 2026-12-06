/* Typed mode rules and named workspaces. */
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {checkNamedDocuments}=require('./check-named-documents.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');let browser;
(async()=>{
 const target=process.argv[2]||require('node:path').join(__dirname,'../build/index.html');browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(/^https?:/.test(target)?target:pathToFileURL(path.resolve(target)).href,{timeout:120000});await page.waitForFunction(()=>window.cardBlocks?.valid(),null,{timeout:120000});const currentSchema=await page.evaluate(()=>window.cardBlocks.schema.version);assert.ok(currentSchema>=184);
 const code='Card{name:"Mode sockets",properties:{card_types:[Instant]},abilities:[Spell{modes:{count:{minimum:0,maximum:2},options:[{weight:1,do:[]},{weight:2,do:[]}],rules:{repetition:MayRepeat,availability:Unchosen(ThisTurn),surcharge:Some({parts:[]}),targets:Distinct,acceptance:MayDecline},mechanism:Announced{chooser:OneOf(OpponentsOf(You)),method:Random},budget:Some(5)},do:[]}]}';
 await page.evaluate(async code=>{const d=window.cardBlocks,r=await d.parseCode(code);if(!r.valid)throw Error(r.error);d.loadIR(d.parseExact(r.ir),false,d.parseExact(r.document));},code);await page.waitForFunction(()=>window.cardBlocks.valid()&&window.cardBlocks.generated().faces[0].name==='Mode sockets');
 await page.evaluate(()=>{const d=window.cardBlocks,b=d.workspace.getAllBlocks(false).find(b=>b.state.ty.named==='ModeSelection');if(!b.state.simpleModeCount)throw Error('Expected direct mode bounds');b.setFieldValue('3','_M_MAX');});await page.waitForFunction(()=>window.cardBlocks.valid()&&window.cardBlocks.generated().faces[0].abilities[0].args.announcement.modes.count.maximum.args===3);
 await page.locator('#block-search').fill('may repeat');assert.ok(await page.evaluate(()=>window.cardBlocks.workspace.getFlyout().getWorkspace().getAllBlocks(false).some(b=>b.state.ty.named==='ModeRepetition'&&b.state.variant==='MayRepeat')));await page.locator('#block-search').fill('');
 await checkNamedDocuments(page,'modes');
 await checkNamedDocuments(page,'mode-scopes');
 assert.deepEqual(errors,[]);await browser.close();
})().catch(async e=>{console.error(e);if(browser)await browser.close();process.exitCode=1;});
