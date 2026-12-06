/* Typed movement destinations and named workspaces. */
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {checkNamedDocuments}=require('./check-named-documents.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');let browser;
(async()=>{
 const input=process.argv[2]||require('node:path').join(__dirname,'../build/index.html');browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
 const page=await browser.newPage({viewport:{width:1580,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(/^https?:/.test(input)?input:pathToFileURL(path.resolve(input)).href,{timeout:120000});await page.waitForFunction(()=>window.cardBlocks?.valid(),null,{timeout:120000});
 const epoch=await page.evaluate(()=>window.cardBlocks.schema.version);assert.ok(epoch>=186);
 assert.deepEqual(await page.evaluate(()=>{const t=window.cardBlocks.schema.types;return [!!t.MovementDestination,!!t.BattlefieldArrival,!!t.ExileArrival,!!t.CardArrival,!!t.ConjureDestination];}),[true,true,true,true,true]);
 assert.deepEqual(await page.evaluate(()=>window.cardBlocks.schema.types.Operation.variants.find(v=>v.wire==='Move').fields.fields.map(f=>f.name)),['objects','destination','qualifiers']);
 // Edit actual destination blocks; modifiers follow the chosen zone.
 const editCode='Card{name:"Destination edit",properties:{card_types:[Instant]},abilities:[Spell{do:[MoveObjects{objects:One(This),destination:Exile{}}]}]}';
 await page.evaluate(async code=>{const d=window.cardBlocks,r=await d.parseCode(code);if(!r.valid)throw Error(r.error);d.loadIR(d.parseExact(r.ir),false,d.parseExact(r.document));},editCode);
 await page.waitForFunction(()=>window.cardBlocks.valid()&&window.cardBlocks.generated().faces[0].name==='Destination edit');
 await page.locator('#details').click();
 await page.evaluate(()=>window.cardBlocks.workspace.getAllBlocks(false).find(b=>b.state.ty.named==='MovementDestination').setFieldValue('FaceDown','_F_visibility'));
 await page.waitForFunction(()=>window.cardBlocks.valid()&&window.cardBlocks.generated().faces[0].abilities[0].args.body.instructions[0].args.operation.args.destination.Exile.visibility==='FaceDown');
 await page.evaluate(()=>window.cardBlocks.workspace.getAllBlocks(false).find(b=>b.state.ty.named==='MovementDestination').setFieldValue('Library','VARIANT'));
 await page.waitForFunction(()=>window.cardBlocks.valid()&&!!window.cardBlocks.generated().faces[0].abilities[0].args.body.instructions[0].args.operation.args.destination.Library);
 await page.evaluate(()=>window.cardBlocks.workspace.getAllBlocks(false).find(b=>b.state.ty.named==='LibraryPosition').setFieldValue('Bottom','VARIANT'));
 await page.waitForFunction(()=>window.cardBlocks.valid()&&window.cardBlocks.generated().faces[0].abilities[0].args.body.instructions[0].args.operation.args.destination.Library.position==='Bottom');
 await page.locator('#details').click();
 assert.equal(await page.evaluate(()=>{const b=window.cardBlocks.workspace.getAllBlocks(false).find(b=>b.state.ty.named==='MovementDestination');return b.getInput('F_arrival').isVisible();}),false);
 await page.locator('#blocks-tab').click();
 await page.screenshot({path:process.env.BLOCKLY_SCREENSHOT||'/tmp/movement-destinations.png',fullPage:true});
 // A meaningful arrival from an incompatible zone remains recoverable.
 await page.evaluate(()=>{const d=window.cardBlocks,ir=d.generated();ir.faces[0].abilities[0].args.body.instructions[0].args.operation.args.destination={Exile:{visibility:'FaceUp',arrival:{counters:[],states:[{ExiledFor:'EndOfTurn'}]}}};d.loadIR(ir,false);});
 await page.waitForFunction(()=>window.cardBlocks.valid());
 await page.evaluate(()=>window.cardBlocks.workspace.getAllBlocks(false).find(b=>b.state.ty.named==='MovementDestination').setFieldValue('Library','VARIANT'));
 await page.waitForFunction(()=>window.cardBlocks.workspace.getTopBlocks(false).some(b=>b.state.ty.named==='ExileArrival'));
 assert.equal(await page.evaluate(()=>{const d=window.cardBlocks,b=d.workspace.getTopBlocks(false).find(b=>b.state.ty.named==='ExileArrival');return d.fromBlock(b).states[0].ExiledFor;}),'EndOfTurn');
 assert.equal(await page.evaluate(()=>!!window.cardBlocks.valid()),false);
 await page.evaluate(()=>window.cardBlocks.workspace.undo(false));
 await page.waitForFunction(()=>window.cardBlocks.valid()&&!!window.cardBlocks.generated().faces[0].abilities[0].args.body.instructions[0].args.operation.args.destination.Exile);
 await checkNamedDocuments(page,'movement');
 assert.deepEqual(errors,[]);await browser.close();
})().catch(async e=>{console.error(e);if(browser)await browser.close();process.exitCode=1;});
