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
