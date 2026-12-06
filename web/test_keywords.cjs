/* Specific keyword starters and typed sockets. */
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
 const currentSchema=await page.evaluate(()=>window.cardBlocks.schema.version);assert.ok(currentSchema>=183);
 const code='Card{name:"Keyword sockets",properties:{card_types:[Instant]},abilities:[Spell{do:[size=BindValue{value:5},Keyword{actor:You,action:Incubate{amount:3}},Keyword{actor:You,action:Amass{amount:BoundValue(size),creature_type:Orc}}]}]}';
 await page.evaluate(async code=>{const d=window.cardBlocks,r=await d.parseCode(code);if(!r.valid)throw Error(r.error);d.loadIR(d.parseExact(r.ir),false,d.parseExact(r.document));},code);
 await page.waitForFunction(()=>window.cardBlocks.valid()&&window.cardBlocks.generated().faces[0].name==='Keyword sockets');
 await page.evaluate(()=>{const b=window.cardBlocks.workspace.getAllBlocks(false).find(b=>b.state.ty.named==='KeywordAction'&&b.state.variant==='Incubate'),n=b.getInputTargetBlock('F_amount');if(!n.isShadow())throw Error('Incubate amount has no literal socket');n.setFieldValue('4','_VALUE');});
 await page.waitForFunction(()=>window.cardBlocks.valid()&&window.cardBlocks.generated().faces[0].abilities[0].args.body.instructions[1].args.operation.args.action.Incubate.amount.args===4);
 await page.evaluate(()=>{const b=window.cardBlocks.workspace.getAllBlocks(false).find(b=>b.state.ty.named==='KeywordAction'&&b.state.variant==='Amass');b.getInputTargetBlock('F_creature_type').setFieldValue('Goblin','VARIANT');});
 await page.waitForFunction(()=>window.cardBlocks.valid()&&window.cardBlocks.generated().faces[0].abilities[0].args.body.instructions[2].args.operation.args.action.Amass.creature_type==='Goblin');
 const before=await page.evaluate(()=>window.cardBlocks.encode(window.cardBlocks.generated()));
 await page.evaluate(async()=>{const d=window.cardBlocks,p=d.bindings.ports(d.workspace.getTopBlocks(false)[0]).find(p=>p.definition&&d.bindings.metadata(p)?.name==='size');await d.bindings.rename(d.bindings.metadata(p).key,'army_size');});
 await page.waitForFunction(()=>window.cardBlocks.valid()&&window.cardBlocks.bindings.document().bindings.some(b=>b.name==='army_size'));
 assert.equal(await page.evaluate(()=>window.cardBlocks.encode(window.cardBlocks.generated())),before);
 // The flat Effects menu has four disjoint effect groups and two named-action families.
 await page.locator('.blocklyToolboxCategory').filter({has:page.getByText('Effects',{exact:true})}).first().click();await page.evaluate(()=>window.cardBlocks.applyPresentation());
 const topic=await page.evaluate(()=>{const d=window.cardBlocks,rows=d.workspace.getFlyout().getWorkspace().getTopBlocks(false),effects=rows.filter(b=>b.state.pr==='effect'&&!['Keyword','KeywordEach'].includes(b.state.op));return{effects:effects.length,groups:effects.map(b=>b.getField('VARIANT').getOptions(false).map(([,name])=>name)),expected:d.types.Operation.variants.filter(v=>!(/^(Draft|Named$)/.test(v.name)||['Primitive','Form'].includes(v.name))&&!d.schema.authoring.actions[v.wire].control&&!['Keyword','KeywordEach'].includes(v.wire)).map(v=>v.wire)};});assert.equal(topic.effects,4);assert.deepEqual(topic.groups.flat().sort(),topic.expected.sort());
 const families=await page.evaluate(()=>window.cardBlocks.workspace.getFlyout().getWorkspace().getTopBlocks(false).filter(b=>['Keyword','KeywordEach'].includes(b.state.op)).map(b=>b.state.op));assert.ok(families.length>0&&families.length<=2);assert.equal(new Set(families).size,families.length);
 await page.locator('#block-search').fill('win game');assert.ok(await page.evaluate(()=>window.cardBlocks.workspace.getFlyout().getWorkspace().getAllBlocks(false).some(b=>b.state.ty.named==='KeywordAction'&&b.state.variant==='WinGame')));
 await page.locator('#block-search').fill('fight');
 const starter=await page.evaluate(()=>{const d=window.cardBlocks,b=d.workspace.getFlyout().getWorkspace().getAllBlocks(false).find(b=>b.state.ty.named==='KeywordAction'&&b.state.variant==='Fight');if(!b)throw Error('Specific Fight starter is missing');return {parent:!!b.getParent()?.previousConnection,first:!!b.getInput('F_first'),second:!!b.getInput('F_second'),amount:!!b.getInput('F_amount'),other:!!b.getInput('F_other')};});
 assert.deepEqual(starter,{parent:true,first:true,second:true,amount:false,other:false});
 await page.locator('#block-search').fill('');
 await checkNamedDocuments(page,'keywords');
 await checkNamedDocuments(page,'keyword-subjects');
 assert.deepEqual(errors,[]);await browser.close();
})().catch(async e=>{console.error(e);if(browser)await browser.close();process.exitCode=1;});
