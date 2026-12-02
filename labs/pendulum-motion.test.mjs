import test from 'node:test';
import assert from 'node:assert/strict';
import pendulum from './instruments/experimental-physicist.mjs';
import { initialParams } from './trials.mjs';
import { periodAtAngle } from '../engine.mjs';

test('two successive leftward gate crossings time a full independent nonlinear swing',()=>{
  for(const [angle,length,gravity] of [[15,.5,9.78],[75,.5,9.78],[73,.495,9.78],[90,1.5,1.62],[.5,.25,24.79]]){
    const p={angle,length,gravity};
    const motion=pendulum.prepare(p);
    const result=pendulum.sample(p,pendulum.duration(p,motion),motion);
    assert.ok(Math.abs(result.metrics[0].value-periodAtAngle('ideal',angle,length,gravity))<.002);
    assert.equal(typeof pendulum.sample(p,0,motion).metrics[0].value,'string');
    assert.equal(result.crossings,2);
  }
});
test('a zero-degree release stays still and records no timed period',()=>{
  const p={...initialParams(pendulum),angle:0},motion=pendulum.prepare(p);
  assert.equal(pendulum.duration(p,motion),0);
  const s=pendulum.sample(p,0,motion);assert.equal(s.theta,0);
  assert.equal(s.metrics[0].value,'No crossing');
});
