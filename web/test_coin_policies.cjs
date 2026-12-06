/* Explicit coin protocols and named workspaces. */
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {checkNamedDocuments}=require('./check-named-documents.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');let browser;
(async()=>{
 const input=process.argv[2]||require('node:path').join(__dirname,'../build/index.html');browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(/^https?:/.test(input)?input:pathToFileURL(path.resolve(input)).href,{timeout:120000});await page.waitForFunction(()=>window.cardBlocks?.valid(),null,{timeout:120000});
 const epoch=await page.evaluate(()=>window.cardBlocks.schema.version);assert.ok(epoch>=186);
 assert.deepEqual(await page.evaluate(()=>{const t=window.cardBlocks.schema.types;return [!!t.CoinProtocol,!!t.CoinRepetition,!!t.CoinExtent,!!t.CoinStop,!!t.CoinCountSource];}),[true,true,true,true,true]);
 await checkNamedDocuments(page,'coin');
 assert.deepEqual(errors,[]);await browser.close();
})().catch(async e=>{console.error(e);if(browser)await browser.close();process.exitCode=1;});
