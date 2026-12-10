const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(new URL('../index.html',require('node:url').pathToFileURL(__filename)),'utf8');
const code=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function boot(){
  const events={},elements=new Map();
  const document={
    getElementById(id){
      if(!elements.has(id))elements.set(id,{width:1200,height:600,clear(){},getContext(){return{};}});
      return elements.get(id);
    },
    addEventListener(type,fn){(events[type]??=[]).push(fn);}
  };
  const env=vm.createContext({document,localStorage:{getItem:()=>null},window:{addEventListener(){}},HTMLElement:class{}});
  vm.runInContext(code,env);
  const run=code=>vm.runInContext(code,env);
  run("gameState='playing'; resetGameVars(); initTerrain()");
  return {run,key(type,key){
    for(const fn of events[type])fn({key,preventDefault(){}});
  }};
}
function flying(hz,keys){
  const game=boot(),{run}=game;
  keys.forEach(key=>game.key('keydown',key));
  for(let f=0;f<hz;f++)run(`updatePlayer(1/${hz}, 1000/${hz})`);
  const displacement=run('player.x-100');
  const climb=run('300-player.y');
  const before=run('player.x');
  keys.forEach(key=>game.key('keyup',key));
  for(let f=0;f<hz;f++)run(`updatePlayer(1/${hz}, 1000/${hz})`);
  return {displacement,climb,coast:run('player.x')-before,stopSpeed:run('Math.abs(player.vx)')};
}
test('one second of flight matches at 30, 60, and 120 FPS; releases coast briefly',()=>{
  const baseline=flying(60,['ArrowRight']);
  assert.ok(baseline.displacement>394.5&&baseline.displacement<402);
  assert.ok(baseline.coast>52.5&&baseline.coast<58.5);
  assert.ok(baseline.stopSpeed<.09);
  for(const hz of [30,120])assert.ok(Math.abs(flying(hz,['ArrowRight']).displacement-baseline.displacement)<1e-6);
});
test('WASD and arrows match, and climbs or dives do not take away forward speed',()=>{
  const baseline=flying(60,['ArrowRight']).displacement;
  assert.ok(Math.abs(flying(60,['D']).displacement-baseline)<1e-6);
  for(const keys of [['d','w'],['d','s'],['ArrowRight','ArrowDown']]){
    const flight=flying(60,keys);
    assert.ok(Math.abs(flight.displacement-baseline)<1e-6);
    assert.ok(Math.abs(flight.climb)>250);
  }
  assert.equal(flying(60,['ArrowUp']).displacement,0);
  assert.ok(Math.abs(flying(60,['ArrowUp']).climb-flying(60,['d','w']).climb)<1e-6);
});
test('tapping up or down after reaching cruise does not decelerate the forward scroll',()=>{
  const {run,key}=boot();
  key('keydown','ArrowRight');
  run('for(let i=0;i<240;i++)updatePlayer(1/120,1000/120)');
  const prior=run('player.vx');
  assert.ok(Math.abs(prior-323.125*1.5)<.02);
  for(const z of ['ArrowUp','ArrowDown']){
    key('keydown',z);
    run('for(let i=0;i<120;i++)updatePlayer(1/120,1000/120)');
    key('keyup',z);
    assert.ok(run('player.vx')>=prior);
  }
});
test('Sandworm starts at the bottom and climbs smoothly at the same pace across frame rates',()=>{
  const sample=hz=>{
    const {run}=boot();run('spawnSandworm()');
    const first=run('enemies[0].y');
    run(`updateEnemies(1, 1000/${hz}, 1/${hz})`);
    const next=run('enemies[0].y');
    for(let f=1;f<hz;f++)run(`updateEnemies(1, 1000/${hz}, 1/${hz})`);
    return {first,next,total:first-run('enemies[0].y')};
  };
  const a=sample(60),b=sample(120);
  assert.equal(a.first,550);
  assert.ok(a.first-a.next>0&&a.first-a.next<3);
  assert.ok(a.total>110&&a.total<125);
  assert.ok(Math.abs(a.total-b.total)<1e-6);
});

test('the red mini-boss rises slowly and stays visible as it sweeps at any frame rate',()=>{
  const sample=(hz,pace)=>{
    const {run}=boot();
    run('gameTime=20001; spawnEnemy(16); enemies=enemies.filter(e=>e.type==="boss");');
    return run(`(() => {
      const boss=enemies[0],initial=boss.y;
      let oneSecond=0,min=initial,max=initial,maxFrameTravel=0;
      for(let frame=1;frame<=16*${hz};frame++){
        const before=boss.y;
        updateEnemies(${pace}*60/${hz},${pace}*1000/${hz},1/${hz});
        if(frame===${hz})oneSecond=boss.y;
        min=Math.min(min,boss.y);max=Math.max(max,boss.y);
        maxFrameTravel=Math.max(maxFrameTravel,Math.abs(boss.y-before));
        // Move the view with the boss to keep the simulated boss from moving out of range.
        cameraX=boss.x-500;
      }
      return [initial,oneSecond,min,max,maxFrameTravel*${hz}];
    })()`);
  };
  const [initial,oneSecond,min,max,peak]=sample(60,1);
  assert.equal(initial,512);
  assert.ok(initial-oneSecond>15&&initial-oneSecond<25);
  assert.ok(min>=65&&min<66);
  assert.equal(max,initial);
  assert.ok(peak<90);
  for(const [hz,pace] of [[30,1],[120,1],[60,1.5]])
    assert.ok(Math.abs(sample(hz,pace)[1]-oneSecond)<1e-7);
});
