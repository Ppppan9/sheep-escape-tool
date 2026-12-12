// 核心逻辑测试（纯 Node）：验证全部 10 关 100% 可解、零重叠、射线碰撞物理、四大道具与随机种子确定性
import {
  LEVELS, makeLevel, newState, cloneState, animalCells,
  checkEscape, applyTap, applyRemove, applyShuffle, applyFlip, applyUndo,
  solve, validateCustom, fixDeadlocksCustom,
} from '../src/core.js';

let pass = 0, fail = 0;
const check = (c, m) => { if (!c) { fail++; console.log('FAIL:', m); } else pass++; };
const t0 = Date.now();
const S0 = { seed: 20261207, customLevel: false };

console.log(`Testing all ${LEVELS.length} built-in levels...`);
for (let n = 1; n <= LEVELS.length; n++) {
  const lv = makeLevel(S0, n);
  const st = newState(lv);

  // 1. 零越界、零重叠校验
  const used = new Set();
  let overlap = 0, oob = 0;
  for (const p of lv.pieces) {
    for (const [c, r] of animalCells(p)) {
      if (c < 0 || c >= lv.cols || r < 0 || r >= lv.rows) oob++;
      const k = r * lv.cols + c;
      if (used.has(k)) overlap++; else used.add(k);
    }
  }
  check(oob === 0 && overlap === 0, `L${n} (${lv.def.name}) 零越界零重叠`);

  // 2. 求解器 100% 全盘清空
  const plan = solve(lv, st);
  check(plan && plan.length === lv.pieces.length, `L${n} 求解器完整解 (${plan ? plan.length : 0}/${lv.pieces.length} 步)`);

  if (plan) {
    const s = cloneState(st);
    let okAll = true, won = false;
    for (const id of plan) {
      const r = applyTap(lv, s, id);
      if (!r.ok) { okAll = false; break; }
      if (r.win) won = true;
    }
    check(okAll && won && s.over === 'win' && s.remaining === 0, `L${n} 沿解法 100% 清空牧场`);
    const ch = lv.pieces.filter(p => p.kind === 'chick').length;
    const bm = lv.pieces.filter(p => p.kind === 'bomb').length;
    const bk = lv.pieces.filter(p => p.kind === 'blackSheep').length;
    console.log(`  L${String(n).padStart(2)} ${lv.def.name}: ${lv.cols}×${lv.rows}, ${lv.pieces.length} 只 (小鸡 ${ch}, 炸弹羊 ${bm}, 黑羊 ${bk}), 解法 ${plan.length} 步`);
  }
}

// 3. 验证阻挡碰撞物理 + 四大道具（移除 / 洗牌 / 翻转 / 撤回）
{
  const lv = makeLevel(S0, 1);
  const st = newState(lv);
  // 找到一只被挡住的羊
  const blocked = lv.pieces.find(p => !checkEscape(lv, st, p.id).ok);
  check(!!blocked, 'L1 存在被其他羊阻挡的深层羊');
  if (blocked) {
    const rBlk = applyTap(lv, st, blocked.id);
    check(!rBlk.ok && rBlk.why === 'blocked' && st.present[blocked.id] === 1, '点击被阻挡的羊正确返回 blocked 且停留在原位');

    // 翻转道具：翻转后可撤回
    const origDir = st.dirs[blocked.id];
    const rFlip = applyFlip(lv, st, blocked.id);
    check(rFlip.ok && st.dirs[blocked.id] !== origDir, '翻转道具成功将动物 180° 调头');
    const rUndo = applyUndo(lv, st);
    check(rUndo.ok && st.dirs[blocked.id] === origDir, '撤回道具成功还原翻转前朝向');

    // 移除道具：强行移走被挡住的羊
    const before = st.remaining;
    const rRem = applyRemove(lv, st, blocked.id);
    check(rRem.ok && st.remaining === before - 1 && !st.present[blocked.id], '移除道具可强行移走被阻挡的羊');
    check(applyUndo(lv, st).ok && st.remaining === before, '撤回道具成功还原被移除的羊');
  }

  // 洗牌道具：重排后必须 100% 可解
  const rShuf = applyShuffle(lv, st, 8888);
  check(rShuf.ok && solve(lv, st) !== null, '洗牌道具重排后 100% 保持可解');
}

// 4. 搭建器「一键修死锁」验证：构造一个 4 羊互相顶死的循环死锁，修复后可解
{
  const dead = {
    name: '死锁测试', cols: 5, rows: 5,
    pieces: [
      { kind: 'sheep', c: 1, r: 1, dir: 'R' },
      { kind: 'sheep', c: 3, r: 1, dir: 'D' },
      { kind: 'sheep', c: 2, r: 3, dir: 'L' },
      { kind: 'sheep', c: 1, r: 2, dir: 'U' },
    ],
  };
  const v0 = validateCustom(dead);
  check(!v0.solvable, '4 羊循环互卡正确检出死锁');
  const fixed = fixDeadlocksCustom(dead, 42);
  const v1 = validateCustom(fixed);
  check(v1.solvable && v1.steps === 4, '搭建器「一键修死锁」成功修复循环死锁');
}

// 5. 随机种子确定性（5 组种子 × 10 关）
for (let seed = 1; seed <= 5; seed++) {
  for (let n = 1; n <= LEVELS.length; n++) {
    const S = { seed: seed * 37 + 11, customLevel: false };
    const a = makeLevel(S, n), b = makeLevel(S, n);
    check(JSON.stringify(a.pieces) === JSON.stringify(b.pieces), `确定性 seed=${seed} L${n}`);
    check(a.solution && a.solution.length === a.pieces.length, `可解 seed=${seed} L${n}`);
  }
}

console.log(`logic-test: ${pass} passed, ${fail} failed (${Date.now() - t0}ms)`);
process.exit(fail ? 1 : 0);
