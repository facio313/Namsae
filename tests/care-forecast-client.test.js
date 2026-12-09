import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm} from '../src/farm.js';
import {careSelection,forecastPlantCare,previewPlantCare} from '../src/plant-care.js';
import {createCareForecastClient} from '../src/plant-care-forecast-client.js';
const id='bed/meadow/0/0';
function setup(){
  const ctx={farm:createFarm()},sel=careSelection(ctx,id),options={facing:'north'};
  const quote=previewPlantCare(ctx,sel,'screen',2,options);
  return {ctx,sel,options:{...options,token:quote.token}};
}
test('worker requests validate the live selection and transfer an independent copy of its exact garden time',async()=>{
  const {ctx,sel,options}=setup(),original=structuredClone(ctx);
  let payload,worker;
  const client=createCareForecastClient(()=>worker={postMessage(data){payload=data;},terminate(){}});
  const forecast=client.forecast(ctx,sel,'screen',2,options);
  assert.equal(payload.world.farm.elapsed,ctx.farm.elapsed);assert.notEqual(payload.world.farm,ctx.farm);assert.equal(payload.options.token,undefined);assert.equal(payload.options.facing,'north');
  const expected=forecastPlantCare(ctx,sel,'screen',2,options);
  const computed=forecastPlantCare(payload.world,payload.selection,payload.action,payload.dose,payload.options);
  worker.onmessage({data:computed});assert.deepEqual((await forecast).points,expected.points);assert.deepEqual(ctx,original);
  assert.equal((await client.forecast(ctx,sel,'screen',2,{token:'expired'})).ok,false);client.cancel();
});
test('closing a forecast before a worker reply cannot replace a later result and restricted browsers finish locally',async()=>{
  const {ctx,sel,options}=setup(),workers=[];
  const client=createCareForecastClient(()=>{const w={postMessage(){},terminate(){this.ended=true;}};workers.push(w);return w;});
  const first=client.forecast(ctx,sel,'screen',2,options),next=client.forecast(ctx,sel,'screen',2,options);
  assert.equal((await first).ok,false);assert.equal(workers[0].ended,true);
  workers[0].onmessage({data:{ok:true,old:true}});workers[1].onmessage({data:{ok:true,current:true}});
  assert.deepEqual(await next,{ok:true,current:true});client.cancel();
  const blocked=createCareForecastClient(()=>{throw new Error('local browser disallows workers');});
  const fallback=await blocked.forecast(ctx,sel,'screen',2,options);assert.ok(fallback.ok);assert.equal(fallback.points.length,7);
});
