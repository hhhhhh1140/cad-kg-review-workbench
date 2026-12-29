// Run with node --test scripts/test_review_regression.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildEDM, runDesignReview} from '../docs/review-engine.js';
import {executeMcpTool} from '../docs/llm-assistant.js';

const item = (id, value, label='尺寸标注', category='尺寸与公差', x=.1) =>
  ({id, value, label, category, page:1, box:[x,.3,.06,.03]});

function review(extra, {roles={}, header={}, name='input.pdf', ...options}={}) {
  const fields = {
    公司名称:'外部样本厂', 零件名称:'试验件', 图纸编号:'EXT-987', 材料牌号:'40Cr',
    图纸比例:'1:1', 版本:'1.0', 制图人:'甲', 审核人:'乙', 图幅:'A4', ...header
  };
  const items = Object.entries(fields).map(([k,v])=>item(k,v,k,'基本信息'));
  items.push(item('note','去毛刺，未注倒角 C0.2','技术要求','技术要求'), ...extra);
  return runDesignReview(buildEDM({name,items}, null, roles), options);
}

function issue(review, key) {
  const result=review.results.find(r=>r.issueKey===key);
  assert.ok(result, 'Rule did not execute: '+key);
  return result;
}

test('偏差单位、上下堆叠与无法解析的尺寸', () => {
  for (const value of ['24 +0.01/+0.02', '24 +0.01/+0.02 mm', '24 (+0.01/+0.02) mm', '24 +0.01\n+0.02']) {
    assert.equal(review([item('x',value)]).overallGate, 'REJECT_NEEDS_FIX', value);
  }
  const malformed=review([item('x','⌀??±?.?')]);
  assert.equal(malformed.overallGate,'PENDING_ENGINEER_REVIEW');
  assert.equal(malformed.dimensionCoveragePct,0);
  assert.equal(review([item('x','24 +0.02/+0.01 mm')]).overallGate,'READY_FOR_SIGN_OFF');
});

test('偏离仅覆盖指定条目，超时、修改、旧格式均不再豁免', () => {
  const first=item('d0','24.0 +0.01/+0.02');
  const dims=[first,item('d1','52.0 +0.02/+0.08')];
  const key='R-DIM-01::d0';
  const waiver = {note:'ECN-DEMO',scope:issue(review(dims),key).decisionScope,
    validUntil:new Date(Date.now()+86400000).toISOString()};
  const result=review(dims,{exceptions:{[key]:waiver}});
  assert.equal(issue(result,key).status,'APPROVED_EXCEPTION');
  assert.equal(issue(result,'R-DIM-01::d1').status,'FAIL');
  assert.equal(result.blockingFailCount,1);
  assert.equal(result.overallGate,'REJECT_NEEDS_FIX');
  const expired={...waiver,validUntil:'2000-01-01T00:00:00Z'};
  for (const exceptions of [{[key]:expired},{'R-DIM-01':'legacy'}]) {
    assert.equal(review(dims,{exceptions}).blockingFailCount,2);
  }
  const changed=[{...first,value:'24.0 +0.01/+0.09'},dims[1]];
  assert.equal(review(changed,{exceptions:{[key]:waiver}}).blockingFailCount,2);
});

test('人工判定绑定证据、版次和坐标',()=>{
  const d=item('d','⌀27±0.1'), r=item('r','Ra 0.8','表面粗糙度');
  const key='R-FUNC-01::r';
  const initial=review([d,r]);
  const manualDecisions={[key]:{scope:issue(initial,key).decisionScope,status:'PASS'}};
  const accepted=review([d,r],{manualDecisions});
  assert.equal(accepted.overallGate,'READY_FOR_SIGN_OFF');
  assert.notEqual(accepted.runMeta.runId,initial.runMeta.runId);
  for(const changed of [{value:'Ra 6.3'},{box:[.6,.2,.06,.03]},{page:2}]) {
    const edited=review([d,{...r,...changed}],{manualDecisions});
    assert.equal(issue(edited,key).status,'UNKNOWN');
    assert.equal(issue(edited,key).staleDecision,true);
  }
  assert.equal(issue(review([d,r],{manualDecisions,header:{版本:'2.0'}}),key).status,'UNKNOWN');
});

test('轴承面与密封面都需要可比较的 Ra',()=>{
  for(const role of ['BearingSeat','SealingSurface']) {
    for(const [v,expected] of [['Ra 0.8','PASS'],['Ra 3.2','FAIL'],['Rz 0.8','UNKNOWN'],
      ['Rz 6.3','UNKNOWN'],['Ra 0.8 min','UNKNOWN'],['0.8 mm','UNKNOWN']]) {
      const result=review([item('d','⌀27±0.1'),item('r',v,'表面粗糙度')],{roles:{r:role}});
      assert.equal(issue(result,'R-FUNC-01::r').status,expected,v);
    }
  }
});

test('中心距必须具有线性尺寸和明确的特征归属',()=>{
  const header={公司名称:'精成',零件名称:'V28 齿轮盒',材料牌号:'PBT+GF30'};
  const status=items=>review(items,{header}).results.find(r=>r.ruleId==='JC-R-GEARBOX-CENTER')?.status;
  const center=item('c','33.6±0.05','▲中心距');
  const other=item('d','33.6±0.05','中心距');
  assert.equal(status([center]),'PASS');
  for(const items of [[item('l','33.6±0.05','▲总长')],[item('a','33.6°±0.05°','▲中心距')],
    [center,other],[other,center]]) assert.equal(status(items),'UNKNOWN');
});

test('离线检索拒绝版本、直径和牌号冲突，保留合法短实体',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw Error('offline')});
  const query=async q=>{
    const res=await executeMcpTool('search_knowledge_base',{query:q,top_k:5});
    assert.equal(res.ok,true);
    return res.result;
  };
  for(const q of ['GB/T 30512–2024','GB/T 30512 2024版','ISO 578','PBT+GF3','HNBR',
    '斜齿轮直径为80mm动态密封面粗糙度','斜齿轮 Ø27厘米 动态密封面粗糙度']) {
    assert.equal((await query(q)).hits.length,0,q);
  }
  assert.ok((await query('中O环材料')).hits.some(r=>r.id==='KG::JC-PART-MID'));
  assert.ok((await query('GB/T 4208-2017 IP 等级 Ø27')).hits.length);
});
