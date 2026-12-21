// DKL customer inquiry board client (production requires Apps Script deployment).
const CONFIG = {
  apiUrl: 'https://script.google.com/macros/s/AKfycbwKjBOCrtrxnJyYz7ILXfzWTbSmNfcaI4bdukRpvnIEdpU7XKb90y1AxepzJ7uTiTV6/exec',
  // Separate visitor-counter deployment; see docs/visitor-counter.md. Never reuse apiUrl.
  visitorApiUrl: 'https://script.google.com/macros/s/AKfycbyIkY2iZJjZk32aUMWZXk6mCR54C7EWjirZIEN-In5qifL6q7fVUPX9L_96zuQNRX1W/exec',
  // Google Ads conversion '상담 접수 완료'. Fill conversionLabel from the Ads tag setup; empty means no conversion is sent.
  googleAdsId: 'AW-18641663354',
  googleAdsConversionLabel: 'E8ljCOW6tNAdEPrqhLlF'
};
const $ = (id) => document.getElementById(id);
// Page-style navigation: show only the selected section while keeping one stable GitHub Pages site.
// Company profile includes its equipment and registration sub-sections.
const pageGroups={
 home:[],about:['about'],certifications:['equipment','registration'],services:['services'],
 process:['process'],coverage:['coverage'],projects:['projects'],
 directions:['directions'],contact:['contact']
};
const sectionToPage={equipment:'certifications',registration:'certifications'};
function showPage(){
 const hash=decodeURIComponent(location.hash.slice(1));
 const page=pageGroups[hash]?hash:(sectionToPage[hash]||'home');
 document.querySelectorAll('main > section').forEach(section=>{
   const onHome=!section.id;
   section.hidden=page==='home'?!onHome:!pageGroups[page].includes(section.id);
 });
 const certSubnav=document.getElementById('certSubnav');
 if(certSubnav)certSubnav.hidden=page!=='certifications';
 document.querySelectorAll('.nav a').forEach(link=>{
   const active=link.getAttribute('href')==='#'+page || (page==='certifications' && link.classList.contains('nav-dropdown-main'));
   if(active)link.setAttribute('aria-current','page');
   else link.removeAttribute('aria-current');
 });
 document.title=(page==='home'?'DKL':({about:'회사소개',certifications:'인증현황',services:'사업분야',process:'업무절차',coverage:'서비스 지역',projects:'수행실적',directions:'오시는 길',contact:'고객문의'}[page]+' | DKL'));
 // Subsection links in the company profile still scroll to their own target.
 requestAnimationFrame(()=>{
   if(sectionToPage[hash]){
     document.getElementById(hash)?.scrollIntoView({block:'start'});
   }else{
     window.scrollTo({top:0,behavior:'instant'});
   }
 });
}
window.addEventListener('hashchange',showPage);
showPage();

const toggle = $('menuToggle');
const nav = $('nav');
toggle?.addEventListener('click', () => { const open = nav.classList.toggle('open'); toggle.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기'); });
nav?.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {nav.classList.remove('open');toggle.setAttribute('aria-expanded','false');}));
if ($('year')) $('year').textContent = new Date().getFullYear();
const endpoint = CONFIG.apiUrl.trim();
const form = $('consultForm');
const submit = form?.querySelector('button[type="submit"]');
const status = $('formStatus');
const boardStatus = $('boardStatus');
const rows = $('inquiryRows');
function textCell(tr, value, className) { const td=document.createElement('td');td.textContent=String(value||'');if(className)td.className=className;tr.append(td); }
const BOARD_PAGE_SIZE = 10;
let boardItems = [], boardPage = 1;
let boardPager = $('boardPager');
if (!boardPager && rows) {
  boardPager = document.createElement('nav');
  boardPager.id = 'boardPager';
  boardPager.className = 'board-pager';
  boardPager.setAttribute('aria-label', '고객문의 페이지 이동');
  const scroller = rows.closest('.board-table-scroll');
  (scroller || rows.closest('table')).after(boardPager);
}
function renderPager(totalPages) {
  if (!boardPager) return;
  boardPager.replaceChildren();
  if (totalPages <= 1) { boardPager.hidden = true; return; }
  boardPager.hidden = false;
  const add = (label, page, opts={}) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    if (opts.aria) b.setAttribute('aria-label', opts.aria);
    if (opts.current) { b.className = 'is-current'; b.setAttribute('aria-current', 'page'); }
    if (opts.disabled) b.disabled = true;
    else b.addEventListener('click', () => { boardPage = page; renderRows(boardItems, true); });
    boardPager.append(b);
  };
  add('‹', boardPage - 1, { aria: '이전 페이지', disabled: boardPage === 1 });
  for (let i = 1; i <= totalPages; i++) add(String(i), i, { current: i === boardPage, aria: i + '페이지' });
  add('›', boardPage + 1, { aria: '다음 페이지', disabled: boardPage === totalPages });
}
function renderRows(items, keepPage) {
  boardItems = items;
  const totalPages = Math.max(1, Math.ceil(items.length / BOARD_PAGE_SIZE));
  boardPage = keepPage ? Math.min(Math.max(1, boardPage), totalPages) : 1;
  rows.replaceChildren();
  if (!items.length) {const tr=document.createElement('tr');const td=document.createElement('td');td.colSpan=4;td.className='empty-row';td.textContent='공개 승인된 상담 내역이 없습니다.';tr.append(td);rows.append(tr);renderPager(1);return;}
  const start = (boardPage - 1) * BOARD_PAGE_SIZE;
  items.slice(start, start + BOARD_PAGE_SIZE).forEach((item,index)=>{const tr=document.createElement('tr');textCell(tr,start+index+1);textCell(tr,item.title,'board-title');textCell(tr,item.date);textCell(tr,item.status,'board-status-cell');rows.append(tr);});
  renderPager(totalPages);
}

// Projects auto-sync: reads only approved public rows via Apps Script POST.
// Until the Sheet backend is enabled, the six current project cards stay visible.
const projectGrid=$('projectGrid'),projectSyncStatus=$('projectSyncStatus');
let projectToken=null,projectFrame=null,projectTimeout=null;
function renderPublicProjects(items){
 if(!projectGrid)return;
 const cards=document.createDocumentFragment();
 items.forEach((item,index)=>{
   const article=document.createElement('article');
   const ongoing=item.status==='진행중';
   article.className='project-card '+(ongoing?'ongoing':'complete');
   const badge=document.createElement('div');badge.className='project-badge';badge.textContent=ongoing?'진행중':'진행완료';
   const num=document.createElement('span');num.className='project-num';num.textContent=String(index+1).padStart(2,'0');
   const heading=document.createElement('h3');heading.textContent=String(item.name||'');
   const desc=document.createElement('p');desc.textContent=String(item.facility||'');
   article.append(badge,num,heading,desc);cards.append(article);
 });
 projectGrid.replaceChildren(cards);
}
function fetchPublicProjects(){
 if(!endpoint || !projectGrid)return;
 if(projectFrame){projectFrame.remove();projectFrame=null;}
 if(projectTimeout)clearTimeout(projectTimeout);
 const token='projects_'+Date.now()+'_'+Math.random().toString(36).slice(2);
 projectToken=token;
 const frame=document.createElement('iframe');
 frame.name='dklProjectsReceiver';frame.style.display='none';frame.title='공개 수행실적 조회';
 projectFrame=frame;document.body.append(frame);
 const request=document.createElement('form');
 request.method='POST';request.action=endpoint;request.target=frame.name;request.style.display='none';
 for(const [name,value] of Object.entries({mode:'projects',token})){
   const input=document.createElement('input');input.name=name;input.value=value;request.append(input);
 }
 document.body.append(request);request.submit();
 setTimeout(()=>request.remove(),30000);
 projectTimeout=setTimeout(()=>{
   if(projectToken!==token)return;
   projectToken=null;if(projectFrame){projectFrame.remove();projectFrame=null;}
   projectSyncStatus.textContent='기존 수행실적을 표시하고 있습니다.';
 },12000);
}
window.addEventListener('message',event=>{
 if(!projectToken || !/^https:\/\/([a-z0-9-]+\.)*(googleusercontent\.com|google\.com)$/.test(event.origin))return;
 let data=event.data;
 if(typeof data==='string'){try{data=JSON.parse(data);}catch{return;}}
 if(!data || data.type!=='dkl-projects-response' || data.token!==projectToken)return;
 projectToken=null;if(projectTimeout)clearTimeout(projectTimeout);
 if(projectFrame){projectFrame.remove();projectFrame=null;}
 if(!data.ok){projectSyncStatus.textContent='기존 수행실적을 표시하고 있습니다.';return;}
 const items=Array.isArray(data.items)?data.items:[];
 if(items.length)renderPublicProjects(items);
 projectSyncStatus.textContent=items.length?'스프레드시트에서 공개된 수행실적을 표시합니다.':'시트에 공개된 실적이 없어 기존 수행실적을 표시합니다.';
});
fetchPublicProjects();
// Public board uses the Apps Script HTMLService iframe reply.
let boardToken=null, boardFrame=null, boardTimer=null;
function fetchPublicRows(){
 if(!endpoint){boardStatus.textContent='게시판 서버 연결 전입니다.';return;}
 if(boardFrame){boardFrame.remove();boardFrame=null;}
 if(boardTimer){clearTimeout(boardTimer);boardTimer=null;}
 const token='board_'+Date.now()+'_'+Math.random().toString(36).slice(2);
 boardToken=token;boardStatus.textContent='게시판 목록을 불러오는 중입니다…';
 const frame=document.createElement('iframe');
 frame.name='dklBoardReceiver';frame.style.display='none';frame.title='공개 상담 목록 확인';
 boardFrame=frame;document.body.append(frame);
 // Google Apps Script GET response has been returning HTTP 404.
 // Reuse the already-working POST/HtmlService message transport.
 const request=document.createElement('form');
 request.method='POST';request.action=endpoint;request.target=frame.name;request.style.display='none';
 for(const [name,value] of Object.entries({mode:'public',token})){
   const input=document.createElement('input');input.name=name;input.value=value;request.append(input);
 }
 document.body.append(request);request.submit();
 setTimeout(()=>request.remove(),30000);
 boardTimer=setTimeout(()=>{
   if(boardToken!==token)return;
   boardToken=null;frame.remove();if(boardFrame===frame)boardFrame=null;
   boardStatus.textContent='게시판을 불러오지 못했습니다.';
 },30000);
}
$('boardRefresh')?.addEventListener('click',fetchPublicRows);
window.addEventListener('message',event=>{
 if(!boardToken)return;
 // Accept the same trusted Google response origins as the working receipt handler.
 if(!/^https:\/\/([a-z0-9-]+\.)*(googleusercontent\.com|google\.com)$/.test(event.origin))return;
 let data=event.data;
 if(typeof data==='string'){try{data=JSON.parse(data);}catch{return;}}
 if(!data||data.type!=='dkl-board-response'||data.token!==boardToken)return;
 boardToken=null;if(boardTimer){clearTimeout(boardTimer);boardTimer=null;}
 if(boardFrame){boardFrame.remove();boardFrame=null;}
 if(!data.ok){boardStatus.textContent='공개 게시판을 불러오지 못했습니다.';return;}
 renderRows(Array.isArray(data.items)?data.items:[]);
 boardStatus.textContent='관리자가 공개 승인한 문의만 표시됩니다.';
});
fetchPublicRows();
function makeIframe(){let iframe=$('dklInquiryReceiver');if(!iframe){iframe=document.createElement('iframe');iframe.name='dklInquiryReceiver';iframe.id='dklInquiryReceiver';iframe.style.display='none';iframe.title='상담 접수 결과';document.body.append(iframe);}return iframe;}
let waitingToken=null;
window.addEventListener('message',event=>{
 // Accept authenticated Apps Script HTML responses hosted on Google domains; correlate by per-submission token.
 if(!waitingToken)return;
 // Diagnostic: log response origin and message type, never customer data or form fields.
 if(/^https:\/\/([a-z0-9-]+\.)*(googleusercontent\.com|google\.com)$/.test(event.origin)) console.info('[DKL receipt] Message received from Google:',event.origin,'type:',typeof event.data==='object'?event.data?.type:'text');
 const trustedOrigin=/^https:\/\/([a-z0-9-]+\.)*(googleusercontent\.com|google\.com)$/.test(event.origin);
 if(!trustedOrigin)return;
 let data=event.data;
 if(typeof data==='string'){try{data=JSON.parse(data);}catch{return;}}
 if(!data || data.type!=='dkl-inquiry-response'||data.token!==waitingToken)return;
 waitingToken=null;clearTimeout(form._timer);submit.disabled=false;
 if(data.ok){
   form.reset();
   const receipt=$('consultSuccess');
   $('consultReceiptNo').textContent=data.number||'접수번호 확인 필요';
   $('consultEmailNotice').textContent=data.customerEmailSent?'입력하신 이메일로 접수 확인 메일을 발송했습니다.':'이메일을 입력하지 않았거나 확인 메일이 발송되지 않았습니다. 접수번호를 보관해 주세요.';
   if(typeof gtag==='function' && CONFIG.googleAdsConversionLabel) gtag('event','conversion',{send_to:CONFIG.googleAdsId+'/'+CONFIG.googleAdsConversionLabel});
   form.hidden=true;
   receipt.hidden=false;
   receipt.scrollIntoView({behavior:'smooth',block:'center'});
 }
 else status.textContent='접수 실패: '+(data.message||'잠시 후 다시 시도해 주세요.');
});
// Explain HTML form validation failures, which block the submit event itself.
form?.addEventListener('invalid', e=>{
 const field=e.target;
 if(!field || !field.matches('input,select,textarea'))return;
 const label=field.closest('label');
 const fieldName=label?.textContent?.replace('*','').trim().slice(0,35)||'필수 입력 항목';
 status.textContent=field.id==='privacy'?'개인정보 수집 및 이용 동의에 체크해 주세요.':field.id==='email'?'올바른 이메일 주소를 입력해 주세요.':fieldName+' 항목을 확인해 주세요.';
},true);
submit?.addEventListener('click',()=>{
 if(submit.disabled)return;
 if(!form.checkValidity()) {
   const invalid=form.querySelector(':invalid');
   if(invalid?.id==='privacy')status.textContent='개인정보 수집 및 이용 동의에 체크해 주세요.';
   else status.textContent='필수 항목을 모두 입력하고 이메일 주소를 확인해 주세요.';
   status.style.display='block';
   form.reportValidity();
   return;
 }
 status.textContent='입력 내용을 확인했습니다. 상담 접수를 진행합니다…';
 status.style.display='block';
});
form?.addEventListener('submit', e=>{
 e.preventDefault();if(!form.reportValidity())return;
 if(!endpoint){status.textContent='온라인 접수 시스템 연결 전입니다. 전화 055-321-4644로 문의해 주세요.';return;}
 if($('botTrap').value){status.textContent='자동 입력이 감지되어 접수를 진행하지 못했습니다. 화면을 새로고침한 후 다시 작성해 주세요.';return;}
 if(waitingToken){status.textContent='이전 접수 결과를 확인 중입니다. 잠시 기다려 주세요.';return;}
 const token=String(Date.now())+Math.random().toString(36).slice(2);
 waitingToken=token;submit.disabled=true;status.textContent='접수 내용을 전송하고 있습니다…';
 const payload=document.createElement('form');payload.method='POST';payload.action=endpoint;payload.target=makeIframe().name;payload.style.display='none';
 const fields=['subject','region','facility','request','location','name','phone','email','organization','calltime','message'];
 fields.forEach(key=>{const inp=document.createElement('input');inp.name=key;inp.value=$(key)?.value||'';payload.append(inp);});
 for(const [key,value] of Object.entries({token,consent:'yes',website:$('botTrap').value})){const inp=document.createElement('input');inp.name=key;inp.value=value;payload.append(inp);}
 document.body.append(payload);
 // Leave the submitting form attached until the hidden iframe has navigated.
 // Removing it synchronously can interrupt the response navigation in browsers.
 try { payload.submit(); }
 catch(err) {
   waitingToken=null;
   submit.disabled=false;
   status.textContent='전송을 시작하지 못했습니다. 잠시 후 새로고침하여 다시 시도해 주세요.';
   payload.remove();
   return;
 }
 setTimeout(()=>payload.remove(),30000);
 form._timer=setTimeout(()=>{if(waitingToken===token){waitingToken=null;submit.disabled=false;status.textContent='접수 완료 화면으로 연결되지 않았습니다. 실제 접수되었을 수 있으니 접수 확인 이메일과 접수번호를 먼저 확인해 주세요. 중복 접수 방지를 위해 다시 제출하지 마세요.';}},30000);
});
$('consultAgain')?.addEventListener('click',()=>{
 $('consultSuccess').hidden=true;
 form.hidden=false;
 status.textContent='';
 form.reset();
 form.scrollIntoView({behavior:'smooth',block:'start'});
});
$('copyAddress')?.addEventListener('click',async()=>{const addr='경상남도 김해시 인제로 143번지, 2층';try{await navigator.clipboard.writeText(addr);$('addressStatus').textContent='주소가 복사되었습니다.';}catch{$('addressStatus').textContent=addr;}});
