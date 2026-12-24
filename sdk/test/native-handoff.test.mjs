import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'

test('Native staff takeover supersedes stale replies, pauses in background and ignores late completions',async t=>{
  const src=fileURLToPath(new URL('../native-handoff.js',import.meta.url))
  const bundle=await build({entryPoints:[src],bundle:true,globalName:'staff',write:false})
  const browser=await chromium.launch({channel:process.env.NIWA_BROWSER||'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  await page.clock.install()
  await page.setContent('<div class="niwa-morph"><button class="niwa-morph__close"></button><div class="niwa-morph__body"></div></div>')
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  await page.evaluate(()=>{
    const calls=[],messages=[],pending=[],controller=new AbortController()
    const wait=type=>after=>new Promise(resolve=>{calls.push([type,after]);pending.push(resolve)})
    const api={handoff:wait('ask'),replies:wait('poll')}
    const native={MorphController:{isOpen:()=>true},MessageRenderer:{addMessage:text=>messages.push(text)}}
    const live=staff.nativeHandoff({host:document.body,native,api,locale:'sr-Latn',signal:controller.signal})
    window.resolve=(index,human,id)=>pending[index]({human,waiting:false,cursor:id,replies:[{id,text:'Message '+id}]})
    window.hidden=value=>{
      Object.defineProperty(document,'hidden',{value,configurable:true})
      document.dispatchEvent(new Event('visibilitychange'))
    }
    window.snapshot=()=>({calls,messages,active:live.active})
    window.abort=()=>controller.abort()
    window.live=live
    live.sent(false)
  })
  const state=()=>page.evaluate(()=>snapshot())
  await page.clock.fastForward(3100)
  await page.evaluate(()=>{void live.request(); void live.request(); live.sent(false)})
  await page.clock.fastForward(6000)
  assert.deepEqual(await state(),{calls:[['poll',0],['ask',0]],messages:[],active:true})
  await page.evaluate(()=>resolve(1,true,3))
  await page.evaluate(()=>resolve(0,false,1))
  assert.equal((await state()).active,true)
  await page.evaluate(()=>hidden(true))
  await page.clock.fastForward(9000)
  assert.equal((await state()).calls.length,2)
  await page.evaluate(()=>hidden(false))
  await page.evaluate(()=>resolve(2,false,3))
  assert.equal((await state()).active,false)
  await page.clock.fastForward(3100)
  await page.evaluate(()=>{abort();resolve(3,true,4)})
  await page.clock.fastForward(9000)
  assert.deepEqual(await state(),{calls:[['poll',0],['ask',0],['poll',3],['poll',3]],messages:['Message 3'],active:false})
})
