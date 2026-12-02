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
  const displacement=run('Math.hypot(player.x-100,player.y-300)');
  const before=run('player.x');
  keys.forEach(key=>game.key('keyup',key));
  for(let f=0;f<hz;f++)run(`updatePlayer(1/${hz}, 1000/${hz})`);
  return {displacement,coast:run('player.x')-before,stopSpeed:run('Math.abs(player.vx)')};
}
test('one second of flight matches at 30, 60, and 120 FPS; releases coast briefly',()=>{
  const baseline=flying(60,['ArrowRight']);
  assert.ok(baseline.displacement>303&&baseline.displacement<307);
  assert.ok(baseline.coast>41&&baseline.coast<44);
  assert.ok(baseline.stopSpeed<.07);
  for(const hz of [30,120])assert.ok(Math.abs(flying(hz,['ArrowRight']).displacement-baseline.displacement)<1e-6);
});
test('WASD matches arrows and diagonal input is not faster',()=>{
  const baseline=flying(60,['ArrowRight']).displacement;
  assert.ok(Math.abs(flying(60,['D']).displacement-baseline)<1e-6);
  assert.ok(Math.abs(flying(60,['d','w']).displacement-baseline)<1e-6);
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
test('the ship pulls away from a Sandworm shot even with late-game speed scaling',()=>{
  const {run,key}=boot();
  run("bullets.push({x:0,y:308,heading:0,source:'sandworm',type:'enemyHoming',target:player,maxLifeMs:WORM_SHOT_LIFE_MS})");
  key('keydown','ArrowRight');
  for(let f=0;f<60;f++)run("updatePlayer(1/60,25);updateBullets(1.5,25,1/60)");
  assert.ok(Math.abs(run('bullets[0].x')-235)<.1);
  assert.ok(run('player.x-bullets[0].x')>150);
  for(let f=0;f<145;f++)run("updatePlayer(1/60,25);updateBullets(1.5,25,1/60)");
  assert.equal(run('bullets.length'),0);
});
test('Sandworm shots cannot snap around on a reversal',()=>{
  const {run}=boot();
  run("bullets.push({x:250,y:308,heading:0,source:'sandworm',type:'enemyHoming',target:player,maxLifeMs:WORM_SHOT_LIFE_MS})");
  run('updateBullets(1.5,25,1/60)');
  assert.ok(Math.abs(run('bullets[0].heading'))<=1.5/60+1e-9);
  assert.ok(run('bullets[0].x')>250);
});
