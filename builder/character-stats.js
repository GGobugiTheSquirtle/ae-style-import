// Character stat and other-style board display from the original builder.
function createStatReader(CH, CH_BY, OWN) {
const CH_STAT = ['HP', 'MP', '힘', '지능', '속도', '내구', '정신', '행운'];
const CH_FIELDS = [['str', 2], ['int', 3], ['spd', 4], ['luck', 7], ['mp', 1], ['baseEnd', 5], ['baseSpr', 6]];   // 입력칸 ← 스탯 번호 (HP MP 힘 지성 속도 내구 정신 운)
const CH_OV = [['str', '힘'], ['int', '지능'], ['spd', '속도'], ['luck', '행운'], ['mp', 'MP'], ['baseEnd', '내구'], ['baseSpr', '정신']];
const charLabel = c => c.n + (c.s !== '노멀' ? ' ' + c.s : '');
const ownStepIdx = f => { let i = 0; CH.steps.forEach((s, j) => { if ((+f || 0) >= s) i = j; }); return i; };
function ownBoards(c, o) {
  const parts = (c.ob && c.ob.parts) || [];
  if (!o || o.ob === false) return [];
  return o.ob === true ? parts : parts.filter(p => OWN[p.from]);
}
// 보유 캐릭터의 스탯 → { v: [8](직접 수정 반영), wiki: [8], step, notes, boards }
function ownStats(k) {
  const c = CH_BY.get(k), o = OWN[k]; if (!c || !o) return null;
  const i = ownStepIdx(o.f), v = c.f[i].slice(), notes = [];
  if (o.sa && c.sa) {
    c.sa.v.forEach((x, j) => { if (x !== null) v[j] += x; });
    const miss = CH_STAT.filter((_, j) => c.sa.v[j] === null);
    if (miss.length) notes.push(`성도각성 ${miss.join('·')}은 위키에 값이 없어 더하지 않음`);
  }
  const boards = ownBoards(c, o);
  boards.forEach(p => { if (p.v) p.v.forEach((x, j) => { v[j] += x; }); if (p.pct) notes.push(`${charLabel(CH_BY.get(p.from))} 보드의 ${p.pct.join(' · ')}는 적용 규칙이 확인되지 않아 더하지 않음 (필요하면 기타 보정에 직접)`); });
  const wiki = v.slice();
  if (o.ov) CH_OV.forEach(([id]) => { const j = CH_FIELDS.find(x => x[0] === id)[1]; if (o.ov[id] !== undefined && o.ov[id] !== '') v[j] = +o.ov[id] || 0; });
  return { v, wiki, step: CH.steps[i], notes, boards };
}
return {ownStats,labels:CH_STAT};
}
