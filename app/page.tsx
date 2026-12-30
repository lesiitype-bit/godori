'use client';
import { useEffect, useRef, useState } from 'react';
import { Home, Volume2, Footprints, RotateCcw, BookOpen, Armchair, Hand, Cat, ArrowUpRight, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { WorldController, WorldSnapshot } from '@/lib/world';
import type {DecisionView} from '@/lib/learning';
import {streets,buildings,lowWalls,greenArea} from '@/lib/neighborhood';

export default function HomePage() {
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<WorldController | null>(null);
  const [state, setState] = useState<WorldSnapshot | null>(null);
  const [error, setError] = useState('');
  const [lesson,setLesson]=useState<DecisionView|null>(null);
  const [mobileMenu,setMobileMenu]=useState(false);
  useEffect(() => {
    let disposed = false;
    import('@/lib/world').then(({ createWorld }) => {
      if (!disposed && host.current) controller.current = createWorld(host.current, setState);
    }).catch(() => setError('3D 화면을 열지 못했습니다. Chrome 또는 Edge의 그래픽 가속을 켠 뒤 새로고침해 주세요.'));
    return () => { disposed = true; controller.current?.dispose(); controller.current = null; };
  }, []);
  return <main className={`experience${mobileMenu?' mobile-menu-open':''}`}>
    <div ref={host} className="world" aria-label="고도리와 비도리가 사는 옥상 3D 장면" />
    <header className="masthead">
      <div className="wordmark"><span className="little-sun" /><div><h1>고도리와 비도리</h1><p>인천, 인하대학교 후문 근처 · 2000—2004</p></div></div>
      <Button variant="outline" className="mobile-menu-toggle" aria-expanded={mobileMenu} aria-controls="scene-tools" onClick={()=>setMobileMenu(open=>!open)}>{mobileMenu?<X size={15}/>:<Menu size={15}/>} {mobileMenu?'닫기':'메뉴'}</Button>
      <Dialog><DialogTrigger render={<Button variant="outline" className="memory-button" />}><BookOpen size={16}/> 기억 노트</DialogTrigger>
        <DialogContent className="memory-dialog"><DialogHeader><DialogTitle>기억으로 만든 작은 세계</DialogTitle></DialogHeader>
          <p>5층 건물의 옥탑방과 옥상. 동네를 다니다가도 이름을 부르면 함께 계단을 올라 집으로 돌아오던 두 고양이. 옥상 한켠에는 둘이 겨우 들어갈 작은 스티로폼 박스가 있었고, 그곳이 두 아이의 집이었습니다.</p>
          <article><h3>고도리</h3><p>2000년, 구멍가게에서 생후 한 달쯤 데려온 검은 고양이. 꼬리 끝이 약간 꺾여 있었고 호기심이 많았습니다. 사람을 좋아하지만 안기는 것은 싫어했습니다. 스스로 낯선 군인의 목을 베고 잠든 적도 있습니다.</p></article>
          <article><h3>비도리</h3><p>차 밑에서 울던 주황색 줄무늬와 흰색 고양이. 토끼 같은 짧은 꼬리. 사람과 무릎을 아주 좋아했고 고도리와 장난을 많이 쳤습니다. 추락으로 골반 수술을 받은 뒤 약간 절었지만 그 밖에는 같았습니다.</p></article>
          <p className="memory-note">두 아이는 2004년 쥐약을 먹고 돌아와 차례로 세상을 떠났습니다. 이 공간은 함께 살아가던 평범한 오후를 담습니다.</p>
          <p className="memory-note">{state?.lifeStorage} 집 안에 있거나 학교에 간 상태에서 화면을 닫으면, 다시 열 때 비운 시간 중 최대 15분의 생활을 이어갑니다.</p>
          <p className="memory-note">‘시간대’ 버튼으로 골든아워 오후, 노을, 밤을 오갈 수 있습니다. 밤에는 창문 불빛과 옥상 등, 별과 반딧불이가 켜지고, 두 아이 머리 위 말풍선과 이름 카드에 지금의 감정과 그 이유가 함께 표시됩니다.</p>
          <p className="memory-note">외벽의 돌 마감과 푸른 곡면 창은 제공해주신 건물 사진을 참고했습니다. 골목 모퉁이 배치는 지도를 참고했으며, 정확한 치수·옥상 내부·지붕에서 내려오는 길·계단 단면은 재구성입니다. 사진의 촬영 시점은 알 수 없어 당시 모습과 다를 수 있습니다. 비도리의 절뚝거림은 수술 이후 모습이며 어느 다리인지는 특정하지 않았습니다.</p>
          <figure><img src="./reference-building.png" alt="사용자가 제공한 실제 건물 외관. 돌 마감과 푸른 곡면 창이 있는 모퉁이 건물."/><figcaption>제공해주신 건물 사진</figcaption></figure>
          <figure><img src="./reference-map.png" alt="사용자가 빨간 원으로 집 위치를 표시한 동네 지도"/><figcaption>빨간 원으로 표시한 집의 위치</figcaption></figure>
        </DialogContent></Dialog>
    </header>
    <section className="scene-title"><span className="eyebrow">OUR LITTLE ROOFTOP</span><h2>{state?.place ?? '옥상에서 보내는 오후'}</h2><p>조금 떨어져 있어도, 함께.</p></section>
    <aside className="cat-cards" aria-label="두 고양이의 현재 행동">
      {(['godori','bidori'] as const).map(cat=>{const name=cat==='godori'?'고도리':'비도리',decision=state?.learning.latest[cat];return <div className="cat-unit" key={cat}>
        <button className="cat-card" onClick={() => controller.current?.focus(cat)} aria-label={`${name} 가까이 보기`}><span className={`cat-dot ${cat==='godori'?'black':'orange'}`}><Cat size={22}/></span><span><strong>{name}</strong><small>{state?.[cat]??'주변을 살피는 중'}</small>{state?.feelings&&<em className="cat-mood">{state.feelings[cat].label}{state.feelings[cat].reason?` · ${state.feelings[cat].reason}`:''}</em>}</span><ArrowUpRight size={16}/></button>
        <button className="learn-button" disabled={!decision||decision.rated} onClick={()=>{if(decision)setLesson({...decision});}}><span>{decision?.rated?'평가한 선택':decision?'이 선택 가르치기':'자율 선택 기다리는 중'}</span><span>{state?.learning[cat]??0}회</span></button>
        <p className="experience-count">기억하는 장소 {state?.experience[cat]??0}곳 · 스스로 배운 선택 {state?.outcomes[cat]??0}회</p>
      </div>;})}
    </aside>
    <Dialog open={!!lesson} onOpenChange={open=>{if(!open)setLesson(null);}}><DialogContent className="memory-dialog lesson-dialog"><DialogHeader><DialogTitle>{lesson?.cat==='godori'?'고도리':'비도리'}의 선택 가르치기</DialogTitle></DialogHeader>
      <p className="lesson-context">{lesson?.context}</p><h3>{lesson?.label}</h3>
      {lesson?.reason&&<p className="lesson-context">이유 · {lesson.reason}</p>}
      <p>이 상황에서 이 선택이 기억 속 모습과 닮았나요? 이 창을 열었을 때의 선택을 평가합니다.</p>
      <div className="lesson-actions"><Button onClick={()=>{if(lesson)controller.current?.feedback(lesson.cat,lesson.id,1);setLesson(null);}}>닮았어요</Button><Button variant="outline" onClick={()=>{if(lesson)controller.current?.feedback(lesson.cat,lesson.id,-1);setLesson(null);}}>달랐어요</Button></div>
      {lesson?.references.length?<div className="attention-memories"><h3>이번 선택에 참고한 경험</h3>{lesson.references.slice(0,3).map((r,i)=><p key={i}>{r.context}<br/><strong>{r.reward>0?'닮았다고 한 경험':'다르다고 한 경험'}</strong> · 참고 비중 {Math.round(r.weight*100)}%</p>)}</div>:<p className="memory-note">아직 이 행동에 대해 배운 경험이 없어 기본 성향으로 선택했습니다.</p>}
      <p className="memory-note">산책 장소·탐색·쉬기를 학습합니다. 부름에 따라오기와 두 아이의 기본 성격은 유지합니다. 참고 비중은 유사 경험에 주는 가중치이며 정확도는 아닙니다.</p>
      <p className="memory-note">{state?.learning.storage}. 장소 방문과 자율 행동 뒤의 피로·호기심 변화를 스스로 기억하며 다음 선택에 반영합니다. 닮았는지에 대한 평가는 당신이 가르쳐줄 때만 학습합니다.</p>
    </DialogContent></Dialog>
    <div className="scene-tools" id="scene-tools"><Button variant="outline" aria-pressed={state?.cold??false} onClick={()=>controller.current?.setCold(!state?.cold)}>{state?.cold?'포근한 날로':'추운 날'}</Button><Button variant="outline" onClick={()=>controller.current?.setTimeMode(state?.timeMode==='afternoon'?'sunset':state?.timeMode==='sunset'?'night':'afternoon')} title="시간대 바꾸기">{state?.timeMode==='afternoon'?'오후 · 노을로':state?.timeMode==='sunset'?'노을 · 밤으로':'밤 · 오후로'}</Button><Button variant="outline" onClick={() => {controller.current?.overview();setMobileMenu(false);}} title="동네 전체 보기"><Home size={17}/> 동네 보기</Button><Button variant="outline" onClick={()=>{controller.current?.focus('shelter');setMobileMenu(false);}}><Cat size={17}/> 두 아이의 집</Button>
      <Dialog><DialogTrigger render={<Button variant="outline"/>}><BookOpen size={16}/> 생활 기록</DialogTrigger><DialogContent className="memory-dialog"><DialogHeader><DialogTitle>두 아이가 보낸 시간</DialogTitle></DialogHeader>
        <p className="memory-note">실제로 먹고 마시거나 사물을 살펴보고 집에 들어간 기록입니다. 시간은 이 생활을 시작한 뒤 흐른 시뮬레이션 시간입니다.</p>
        {state?.journal.length?<ol className="life-journal">{state.journal.map((e,i)=><li key={`${e.time}-${e.cat}-${i}`}><time>{Math.floor(e.time/3600).toString().padStart(2,'0')}:{Math.floor(e.time/60%60).toString().padStart(2,'0')}:{Math.floor(e.time%60).toString().padStart(2,'0')}</time><div><strong>{e.cat==='godori'?'고도리':'비도리'}</strong><p>{e.text}</p></div></li>)}</ol>:<p>아직 기록할 일이 없어요. 두 아이가 자기 시간을 보내도록 잠시 지켜봐 주세요.</p>}
      </DialogContent></Dialog>
      <Dialog><DialogTrigger render={<Button variant="outline"/>}>동네 지도</DialogTrigger><DialogContent className="memory-dialog"><DialogHeader><DialogTitle>두 아이가 다니는 동네</DialogTitle></DialogHeader>
        <svg viewBox="-105 -95 210 190" className="neighborhood-map" role="img" aria-label="제공한 지도를 참고해 재구성한 골목과 두 고양이의 실시간 위치">
          <rect x="-105" y="-95" width="210" height="190" fill="#d9ddca"/>
          <polygon points={greenArea.map(p=>`${p.x},${p.z}`).join(' ')} fill="#a7b58d"/>
          {streets.map(s=><polyline key={s.id} points={s.points.map(p=>`${p.x},${p.z}`).join(' ')} fill="none" stroke={s.id==='main'?'#9ba49a':'#f0eedb'} strokeWidth={s.width} strokeLinejoin="round" strokeLinecap="round"/>)}
          {buildings.map(b=><rect key={b.id} x={b.x-b.width/2} y={b.z-b.depth/2} width={b.width} height={b.depth} fill={b.tiled?'#526c65':'#b8b29b'} stroke="#9a9e89" strokeWidth=".3"/>)}
          {lowWalls.map(w=><rect key={w.id} x={w.x-w.width/2} y={w.z-w.depth/2} width={w.width} height={w.depth} fill="#6d7561"/>)}
          <rect x="-5" y="-5" width="10" height="9" fill="#cc9f71"/><text x="0" y="-8" textAnchor="middle" fontSize="4" fill="#4e5848">우리 집</text>
          {state&&(['godori','bidori','player'] as const).filter(id=>id!=='player'||state.presence==='outside').map(id=><g key={id}><circle cx={state.positions[id].x} cy={state.positions[id].z} r="2" fill={id==='godori'?'#263730':id==='bidori'?'#d78732':'#f8fcf0'} stroke="#fff" strokeWidth=".55"/><text x={state.positions[id].x+3} y={state.positions[id].z-2} fontSize="3.5" fill="#263730" paintOrder="stroke" stroke="#f5f4e7" strokeWidth=".7">{id==='godori'?'고도리':id==='bidori'?'비도리':'나'}</text></g>)}
        </svg><p className="memory-note">진한 초록 지붕은 기와집, 가는 선은 낮은 담장입니다. 실제 지도에서 길과 건물 배치를 옮겼으며 크기와 높이는 재구성했습니다.</p>
      </DialogContent></Dialog>
      {state?.presence==='outside'?<><Button variant="outline" onClick={() => controller.current?.leave('inside')}><Home size={17}/> 집 안에 있기</Button><Button variant="outline" onClick={() => controller.current?.leave('school')}><Footprints size={17}/> 학교 가기</Button></>:<Button variant="outline" disabled={!state} onClick={() => controller.current?.returnOutside(state?.presence==='inside'?'roof':'street')}><Footprints size={17}/> {state?.presence==='inside'?'옥상으로 나오기':'학교에서 돌아오기'}</Button>}
      <Button variant="outline" aria-label="옥상 장면 다시 시작" onClick={() => controller.current?.reset('roof')}><RotateCcw size={17}/></Button></div>
    <footer className="controls">
      <p className="event-line" role="status">{error || state?.message || '두 아이가 있는 옥상을 준비하고 있습니다…'}{state?.doorWaiting&&state.presence!=='school'&&<button className="door-response" onClick={()=>controller.current?.openDoor()}>문 열어주기</button>}</p>
      <div className="action-bar"><Button disabled={!state || !!error || state.presence!=='outside'} onClick={() => controller.current?.call('godori')}><Volume2 size={18}/> 고도리야</Button><Button disabled={!state || !!error || state.presence!=='outside'} onClick={() => controller.current?.call('bidori')}><Volume2 size={18}/> 비도리야</Button><span className="divider"/><Button disabled={!state || !!error || state.presence!=='outside'} onClick={() => controller.current?.offerHand()}><Hand size={18}/> 손 내밀기</Button><Button disabled={!state || !!error || state.presence!=='outside'} onClick={() => controller.current?.home()}><Home size={18}/><span className="desktop-label">같이 집에 가자</span><span className="mobile-label">집으로</span></Button><Button disabled={!state || !!error || state.presence!=='outside'} className={state?.sitting ? 'selected' : ''} onClick={() => controller.current?.sit()}><Armchair size={18}/> {state?.sitting ? '일어나기' : '앉아 있기'}</Button></div>
      <p className="help">바닥 클릭 · 이동 <span>드래그 · 둘러보기</span><span>휠 · 가까이 보기</span></p>
    </footer>
  </main>;
}
