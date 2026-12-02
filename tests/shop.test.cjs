const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
function boot(){
  const element=()=>({
    width:1200,height:600,style:{},children:[],
    classList:{add(){},remove(){}},
    getContext(){return {};},focus(){},setAttribute(){},addEventListener(){},
    replaceChildren(){this.children=[];},append(...children){this.children.push(...children);},
    get childElementCount(){return this.children.length;}
  });
  const elements=new Map();
  const document={
    getElementById(id){
      if(!elements.has(id))elements.set(id,element());
      return elements.get(id);
    },
    createElement:element,querySelectorAll:()=>[],addEventListener(){}
  };
  const callbacks=[];
  const context=vm.createContext({document,localStorage:{getItem:()=>null},window:{addEventListener(){}},
    setTimeout(fn){callbacks.push(fn);}});
  vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
  return {run:code=>vm.runInContext(code,context),elements,callbacks};
}
test('funded purchases use the displayed catalog tier and update credit and ship level',()=>{
  const {run,elements}=boot();
  run("credits=300;gameState='playing';showShop()");
  assert.equal(run('credits'),300);
  assert.equal(run("getUpgradeOffer('plasma').cost"),100);
  assert.equal(run("purchaseUpgrade('plasma')"),true);
  assert.equal(run('credits'),200);
  assert.equal(elements.get('runCredits').textContent,200);
  assert.equal(elements.get('shipLevel').textContent,1);
  assert.equal(run("getUpgradeOffer('plasma').cost"),200);
  assert.equal(run("purchaseUpgrade('torpedo')"),false);
  assert.equal(run("purchaseUpgrade('plasma')"),true);
  assert.equal(run('credits'),0);
  assert.equal(run("purchaseUpgrade('plasma')"),false);
});
test('the shop does not allow purchases after closing and duplicate closes queue one resume',()=>{
  const {run,callbacks}=boot();
  run("credits=100;gameState='playing'");
  assert.equal(run("purchaseUpgrade('plasma')"),false);
  run("showShop();closeShop();closeShop()");
  assert.equal(callbacks.length,2); // one opening fade, one resume
  assert.equal(run("purchaseUpgrade('plasma')"),false);
  assert.equal(run('credits'),100);
});
