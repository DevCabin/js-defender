const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
function boot(random){
  const elements=new Map();
  const document={
    getElementById(id){
      if(!elements.has(id))elements.set(id,{width:1200,height:600,getContext(){return {};}});
      return elements.get(id);
    },
    addEventListener(){}
  };
  const math=Object.create(Math);
  math.random=()=>random.value;
  const context=vm.createContext({document,localStorage:{getItem:()=>null},window:{addEventListener(){}},Math:math});
  vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
  return code=>vm.runInContext(code,context);
}
test('opening pace is bounded even for the longest possible random gaps and resets on replay',()=>{
  const run=boot({value:.99999});
  const result=run(`(() => {
    const spawnTimes=[];
    for(let t=0;t<=30000;t+=10)if(regularEnemyDue(t,10))spawnTimes.push(t);
    return spawnTimes.join(',');
  })()`);
  assert.equal(result,'3200,7700,12200,16700,21200,25700');
  run('resetGameVars()');
  assert.equal(run('regularEnemyDue(3199,16)'),false);
  assert.equal(run('regularEnemyDue(3200,16)'),true);
});
test('boss timing and the legacy regular spawn chance still apply after the opener',()=>{
  const random={value:.9},run=boot(random);
  run('gameTime=20001;spawnEnemy(16)');
  assert.equal(run("enemies.filter(e=>e.type==='boss').length"),1);
  assert.equal(run('regularEnemyDue(30001,16)'),false);
  random.value=0;
  assert.equal(run('regularEnemyDue(30001,16)'),true);
});
test('every enemy payout is tripled and then rounded to a multiple of five',()=>{
  const run=boot({value:.9});
  for(const [type,expected] of Object.entries({fighter:5,bomber:15,bouncer:20,dinosaur:30,boss:150,sandworm:360})){
    assert.equal(run(`creditsForDefeat('${type}')`),expected);
  }
});
test('a defeated fighter awards credits once without changing the score award',()=>{
  const run=boot({value:.9});
  run("enemies.push({type:'fighter',x:0,y:100,width:25,height:20,vx:0,vy:0,health:0})");
  run("playExplosionSound=()=>{};updateEnemies(1,16,0.016);updateEnemies(1,16,0.016)");
  assert.equal(run('credits'),5);
  assert.equal(run('score'),100);
  assert.equal(run('enemies.length'),0);
});

test('every scheduled regular air arrival produces two separated enemies of the same type',()=>{
  for(const [roll,type] of [[.04,'fighter'],[.2,'bomber'],[.58,'bouncer']]){
    const run=boot({value:roll});
    run('gameTime=3200;spawnEnemy(16)');
    assert.equal(run('enemies.length'),2,type);
    assert.equal(run('enemies.map(e=>e.type).join()'),type+','+type);
    assert.equal(run('enemies[0].health'),run('enemies[1].health'));
    assert.ok(run('enemies[1].x-enemies[0].x')>=128);
    assert.ok(run('Math.abs(enemies[1].y-enemies[0].y)')>=75);
    assert.ok(run('enemies[1].y>=45&&enemies[1].y+enemies[1].height<=canvas.height-75'));
    run('gameTime=3201;spawnEnemy(16)');
    assert.equal(run('enemies.length'),2);
  }
});
test('late regular air spawns double, but ground and bosses do not',()=>{
  const random={value:.38},run=boot(random);
  run('resetGameVars(); initTerrain(); gameTime=15200;spawnEnemy(16)');
  assert.equal(run('enemies.map(e=>e.type).join()'),'dinosaur');
  random.value=0;
  run('enemies=[];gameTime=180001;spawnEnemy(16)');
  assert.equal(run('enemies.map(e=>e.type).join()'),'fighter,fighter,boss,sandworm');
});
