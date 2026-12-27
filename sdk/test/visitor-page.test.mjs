import test from 'node:test'
import assert from 'node:assert/strict'
import {visitorPage} from '../visitor-page.js'

test('chat identifies the current offer or family without sharing the browser address',()=>{
  const url='https://store.test'
  const products=[{id:'coat',url:url+'/manteau/'},{id:'hat',url:url+'/hat'},
    ...['s','m'].map(id=>({id,variant:{groupId:'linen'},url:url+'/linen?niwa_offer='+id}))]
  const page=(path,selection)=>visitorPage({store:{url},products},{pagePaths:['/help']},url+path,selection)
  assert.deepEqual(page('/manteau?token=private#size'),{productId:'coat',client:{}})
  assert.equal(page('/hat').productId,'hat')
  assert.deepEqual(page('/linen'),{client:{group:'linen'}})
  assert.equal(page('/linen?niwa_offer=m').productId,'m')
  assert.equal(page('/linen','s').productId,'s')
  assert.deepEqual(page('/help/?email=private'),{client:{page:'/help'}})
  assert.deepEqual(page('/account/private'),{client:{}})
  products.push({id:'another',url:url+'/hat/'})
  assert.deepEqual(page('/hat'),{client:{}})
})
