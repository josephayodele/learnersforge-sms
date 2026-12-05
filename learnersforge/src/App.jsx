import { useState, useEffect, useCallback, useMemo, useRef, Fragment } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import CCTVModule from "./CCTVModule";
import { getStudents, getDashboard, getReportCard, emailReportCards, getBroadsheet, getCumulative, getTerms, getClasses, createClass, updateClass, deleteClass, getSubjects,
         createSubject, deleteSubject, getClassSubjects, mapClassSubject, unmapClassSubject,
         getAcademicYears, createAcademicYear, setCurrentAcademicYear, setCurrentTerm,
         getPromotionPreview, bulkPromote,
         getCaTypes, getCaTypesAll, saveCaTypes, getGrades, submitGrades, resetScores, getBehaviour, saveBehaviour, getComments, saveComments,
         createExam, createStudent, getStudent, updateStudent, importStudents, deleteStudent, bulkDeleteStudents, getSchoolSettings, updateSchoolSettings,
         getRemarkRanges, createRemarkRange, updateRemarkRange, deleteRemarkRange, getMe, getMyAssignments,
         getStaff, createStaff, updateStaff, getStaffMember, importStaff, getStaffAssignments, saveStaffAssignments, deleteStaff,
         getAttendance, submitAttendance, getTermAttendance, saveTermAttendance, aiChat,
         getExams, getExam, addExamQuestions, deleteExam, updateExamMeta,
         getExamSubmissions, getSubmission, gradeSubmission,
         getMyExams, getMyExam, submitMyExam, getMyResults, getMyResultDetail, getPublicSchoolInfo,
         getRoutes, createRoute, updateRoute, deleteRoute, getTransportAssignments, assignTransport, unassignTransport, recordTransportFee,
         getStaffAttendance, saveStaffAttendance as apiSaveStaffAttendance, getLeave, requestLeave, decideLeave, getHrPayroll, savePayroll, markPayrollPaid,
         getPerfAnalytics, getAttAnalytics, getFinanceAnalytics, getAdmissionAnalytics,
         getAssignments, createAssignment, updateAssignment, deleteAssignment, getAssignmentSubmissions, gradeAssignment, getMyOnlineAssignments, submitMyAssignment,
         getAudiences, getCommunications, sendCommunication, getEvents, saveEvent as apiSaveEvent, updateEvent, deleteEvent as apiDeleteEvent, sendEventReminder, getParentPreview,
         getInvoices, recordPayment, getExpenses, addExpense, getPayroll as apiGetPayroll, getFeeSummary,
         getFeeStructures, createFeeStructure, updateFeeStructure, deleteFeeStructure, generateInvoices,
         getInventory, createItem, issueItem as apiIssueItem, restockItem as apiRestockItem,
         getHostels, getRooms, allocateRoom, getVisitors, logVisitor, createHostel, createRoom,
         getBooks, getLoans, createBook, issueBook, returnBook as apiReturnBook,
         getMessages, sendMessage, getNotifications,
         login as apiLogin } from "./api/client";

// Map a backend student row (first_name/last_name/class_name/student_id …)
// onto the field names the UI components render (name/avatar/class/fees/gpa).
const normStudent = (s = {}) => {
  const name = s.name || [s.first_name, s.last_name].filter(Boolean).join(" ").trim();
  const initials = ((s.first_name?.[0] || name?.[0] || "") + (s.last_name?.[0] || "")).toUpperCase();
  return {
    ...s,
    name,
    avatar: s.avatar || initials,
    class: s.class || s.class_name || "—",
    fees: s.fees || s.fee_status || "—",
    gpa: s.gpa ?? s.cgpa ?? "—",
  };
};

// Currency / number formatters for dashboard stats.
const fmtNaira = (n) => "₦" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 0 });
const fmtNum   = (n) => Number(n || 0).toLocaleString("en-NG");

// Print the current sheet with a blank document title, so the browser's
// header/footer doesn't stamp the app name across the top of the PDF.
const printSheet = (name) => {
  const prev = document.title;
  if (name && String(name).trim()) { document.title = String(name).trim(); } else
  document.title = " "; // non-breaking space → blank centre header
  const restore = () => { document.title = prev; window.removeEventListener("afterprint", restore); };
  window.addEventListener("afterprint", restore);
  window.print();
};

const C = {
  navy:"#0D1B2A", navyMid:"#1A2E45", navyLight:"#243B55",
  accent:"#2ECC9A", accentDark:"#1FAF82", accentLight:"#E8FBF4",
  amber:"#F59E0B", amberLight:"#FEF3C7",
  coral:"#EF4444", coralLight:"#FEE2E2",
  sky:"#3B82F6", skyLight:"#EFF6FF",
  purple:"#8B5CF6", purpleLight:"#F5F3FF",
  orange:"#F97316", orangeLight:"#FFF7ED",
  teal:"#14B8A6", tealLight:"#F0FDFA",
  text:"#0D1B2A", textMid:"#4B5563", textMuted:"#9CA3AF",
  border:"#E5E7EB", borderDark:"#D1D5DB",
  surface:"#FFFFFF", pageBg:"#F8FAFC", sidebarW:240,
};

const G = `
  @import url('https://fonts.googleapis.com/css2?family=Sora:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');
  *{box-sizing:border-box;margin:0;padding:0;}
  body{font-family:'Sora',sans-serif;background:${C.pageBg};color:${C.text};}
  ::-webkit-scrollbar{width:5px;height:5px;}
  ::-webkit-scrollbar-thumb{background:${C.borderDark};border-radius:99px;}
  input,select,textarea,button{font-family:'Sora',sans-serif;}
  @keyframes fadeIn{from{opacity:0;transform:translateY(7px);}to{opacity:1;transform:translateY(0);}}
  @keyframes slideUp{from{opacity:0;transform:translateY(18px);}to{opacity:1;transform:translateY(0);}}
  @keyframes pulse{0%,100%{opacity:1;}50%{opacity:.4;}}
  @keyframes spin{to{transform:rotate(360deg);}}
  @keyframes qrScan{0%{top:8px;}50%{top:calc(100% - 8px);}100%{top:8px;}}
  /* No 'forwards' — a persisted transform would trap position:fixed children
     (modals/toasts) inside this container instead of the viewport. */
  .fi{animation:fadeIn .25s ease;}
  .su{animation:slideUp .28s ease;}
  /* ── Mobile responsiveness ──
     Collapse inline multi-column grids to a single column and stop fixed-width
     inputs/tables from overflowing the viewport on small screens.
     NOTE: never put overflow-x on html/body — it makes the document the scroll
     container and breaks the sticky sidebar/topbar. Contain overflow on <main>
     (a sibling of the sidebar) instead. */
  @media (max-width:768px){
    main{overflow-x:hidden;}
    /* Collapse inline multi-column grids anywhere (main content + portaled modals). */
    div[style*="grid-template-columns"]{grid-template-columns:1fr !important;}
    input:not([type=checkbox]):not([type=radio]), select, textarea{max-width:100% !important;}
  }
`;

// ── Primitives ────────────────────────────────────────────────────────────────
const Badge = ({color="gray",children,size="md"}) => {
  const m={green:{bg:C.accentLight,text:C.accentDark},red:{bg:C.coralLight,text:"#991B1B"},amber:{bg:C.amberLight,text:"#92400E"},blue:{bg:C.skyLight,text:"#1D4ED8"},purple:{bg:C.purpleLight,text:"#6D28D9"},orange:{bg:C.orangeLight,text:"#9A3412"},teal:{bg:C.tealLight,text:"#0F766E"},gray:{bg:"#F3F4F6",text:C.textMid}};
  const c=m[color]||m.gray;
  return <span style={{display:"inline-block",padding:size==="sm"?"1px 8px":"2px 10px",borderRadius:99,fontSize:size==="sm"?10:11,fontWeight:700,letterSpacing:".3px",background:c.bg,color:c.text,textTransform:"uppercase",whiteSpace:"nowrap"}}>{children}</span>;
};
const Avatar = ({initials,size=36,color=C.accent}) => (
  <div style={{width:size,height:size,borderRadius:"50%",background:color+"22",border:`2px solid ${color}44`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:size*.32,fontWeight:700,color,flexShrink:0}}>{initials}</div>
);
const Card = ({children,style={},onClick,className,id}) => (
  <div onClick={onClick} className={className} id={id} style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:14,padding:"18px 20px",cursor:onClick?"pointer":"default",transition:"box-shadow .15s,transform .15s",...style}}
    onMouseEnter={e=>{if(onClick){e.currentTarget.style.boxShadow="0 4px 20px rgba(0,0,0,.08)";e.currentTarget.style.transform="translateY(-1px)";}}}
    onMouseLeave={e=>{e.currentTarget.style.boxShadow="none";e.currentTarget.style.transform="translateY(0)"}}
  >{children}</div>
);
const Btn = ({children,onClick,variant="primary",size="md",style={},disabled,type="button"}) => {
  const base={display:"inline-flex",alignItems:"center",gap:6,border:"none",borderRadius:8,fontWeight:600,cursor:disabled?"not-allowed":"pointer",transition:"all .15s",opacity:disabled?.5:1,fontSize:size==="sm"?12:size==="lg"?15:13,padding:size==="sm"?"5px 12px":size==="lg"?"11px 22px":"8px 16px"};
  const vs={primary:{background:C.accent,color:"#fff"},secondary:{background:C.surface,color:C.text,border:`1px solid ${C.border}`},danger:{background:C.coral,color:"#fff"},ghost:{background:"transparent",color:C.textMid},navy:{background:C.navy,color:"#fff"},amber:{background:C.amber,color:"#fff"},teal:{background:C.teal,color:"#fff"}};
  return <button type={type} disabled={disabled} onClick={onClick} style={{...base,...(vs[variant]||vs.primary),...style}} onMouseEnter={e=>{if(!disabled)e.currentTarget.style.filter="brightness(1.08)"}} onMouseLeave={e=>{e.currentTarget.style.filter="none"}}>{children}</button>;
};
const Input = ({label,value,onChange,placeholder,type="text",style={}}) => (
  <div style={{display:"flex",flexDirection:"column",gap:4,...style}}>
    {label&&<label style={{fontSize:11,fontWeight:700,color:C.textMid,letterSpacing:".4px",textTransform:"uppercase"}}>{label}</label>}
    <input type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}
      style={{padding:"8px 12px",borderRadius:8,border:`1px solid ${C.border}`,fontSize:13,outline:"none",background:C.surface,color:C.text,transition:"border .15s"}}
      onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>e.target.style.borderColor=C.border}/>
  </div>
);
const Sel = ({label,value,onChange,options,style={}}) => (
  <div style={{display:"flex",flexDirection:"column",gap:4,...style}}>
    {label&&<label style={{fontSize:11,fontWeight:700,color:C.textMid,letterSpacing:".4px",textTransform:"uppercase"}}>{label}</label>}
    <select value={value} onChange={e=>onChange(e.target.value)} style={{padding:"8px 12px",borderRadius:8,border:`1px solid ${C.border}`,fontSize:13,outline:"none",background:C.surface,color:C.text,cursor:"pointer"}}>
      {options.map(o=><option key={o.value??o} value={o.value??o}>{o.label??o}</option>)}
    </select>
  </div>
);
// A dropdown that allows selecting several options (checkbox list). `values` is an
// array of the selected option values; empty = nothing selected (caller decides what
// that means, e.g. "all"). Closes on outside-click or Escape.
const MultiSel = ({label,values,onChange,options,placeholder="Select…",style={}}) => {
  const [open,setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onEsc = e => { if (e.key==="Escape") setOpen(false); };
    document.addEventListener("mousedown",onDoc); document.addEventListener("keydown",onEsc);
    return () => { document.removeEventListener("mousedown",onDoc); document.removeEventListener("keydown",onEsc); };
  }, [open]);
  const norm = o => (o && o.value!==undefined) ? o : {value:o,label:o};
  const opts = options.map(norm);
  const toggle = v => onChange(values.includes(v) ? values.filter(x=>x!==v) : [...values,v]);
  const chosen = opts.filter(o=>values.includes(o.value));
  const summary = chosen.length===0 ? placeholder : chosen.length<=2 ? chosen.map(o=>o.label).join(", ") : `${chosen.length} selected`;
  return (
    <div style={{display:"flex",flexDirection:"column",gap:4,...style}}>
      {label&&<label style={{fontSize:11,fontWeight:700,color:C.textMid,letterSpacing:".4px",textTransform:"uppercase"}}>{label}</label>}
      <div ref={ref} style={{position:"relative"}}>
        <button type="button" onClick={()=>setOpen(o=>!o)}
          style={{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,padding:"8px 12px",borderRadius:8,border:`1px solid ${open?C.accent:C.border}`,fontSize:13,background:C.surface,color:chosen.length?C.text:C.textMuted,cursor:"pointer",textAlign:"left"}}>
          <span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{summary}</span>
          <span style={{color:C.textMuted,fontSize:10,flexShrink:0,transform:open?"rotate(180deg)":"none",transition:"transform .15s"}}>▾</span>
        </button>
        {open && (
          <div style={{position:"absolute",top:"calc(100% + 4px)",left:0,right:0,zIndex:50,background:C.surface,border:`1px solid ${C.border}`,borderRadius:8,boxShadow:"0 6px 22px rgba(13,27,42,.14)",padding:5,maxHeight:230,overflowY:"auto"}}>
            {opts.map(o => {
              const on = values.includes(o.value);
              return (
                <label key={o.value} style={{display:"flex",alignItems:"center",gap:9,padding:"7px 9px",borderRadius:6,cursor:"pointer",fontSize:13,color:C.text,background:on?C.accentLight:"transparent"}}>
                  <input type="checkbox" checked={on} onChange={()=>toggle(o.value)} style={{width:15,height:15,cursor:"pointer",accentColor:C.accent}}/>
                  {o.label}
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
const Tabs = ({tabs,active,onChange}) => (
  <div style={{display:"flex",gap:2,background:"#F1F5F9",borderRadius:10,padding:4,flexWrap:"wrap"}}>
    {tabs.map(t=><button key={t.id} onClick={()=>onChange(t.id)} style={{padding:"7px 14px",borderRadius:8,border:"none",fontSize:12,fontWeight:600,cursor:"pointer",transition:"all .15s",background:active===t.id?C.surface:"transparent",color:active===t.id?C.text:C.textMid,boxShadow:active===t.id?"0 1px 4px rgba(0,0,0,.08)":"none"}}>{t.label}</button>)}
  </div>
);
const Toggle = ({value,onChange,label}) => (
  <div style={{display:"flex",alignItems:"center",gap:10,cursor:"pointer"}} onClick={()=>onChange(!value)}>
    <div style={{width:40,height:22,borderRadius:99,background:value?C.accent:C.border,position:"relative",transition:"background .2s",flexShrink:0}}>
      <div style={{width:16,height:16,borderRadius:"50%",background:"#fff",position:"absolute",top:3,left:value?21:3,transition:"left .2s"}}/>
    </div>
    {label&&<span style={{fontSize:13,color:C.textMid}}>{label}</span>}
  </div>
);
// Rendered through a portal to document.body so it centers on the viewport even
// when an ancestor establishes a containing block (CSS transform/filter/etc).
const Modal = ({title,onClose,children,width=560}) => createPortal(
  <div style={{position:"fixed",inset:0,background:"rgba(13,27,42,.65)",zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center",padding:20}} onClick={onClose}>
    <div onClick={e=>e.stopPropagation()} className="su" style={{background:C.surface,borderRadius:16,width:"100%",maxWidth:width,maxHeight:"92vh",overflow:"auto",boxShadow:"0 24px 60px rgba(0,0,0,.2)"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"16px 22px",borderBottom:`1px solid ${C.border}`,position:"sticky",top:0,background:C.surface,zIndex:1}}>
        <span style={{fontSize:15,fontWeight:700}}>{title}</span>
        <button onClick={onClose} style={{background:"none",border:"none",fontSize:22,cursor:"pointer",color:C.textMuted,lineHeight:1}}>×</button>
      </div>
      <div style={{padding:"18px 22px"}}>{children}</div>
    </div>
  </div>,
  document.body
);
const StatCard = ({label,value,sub,color=C.accent,icon}) => (
  <Card>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
      <div>
        <div style={{fontSize:11,fontWeight:700,color:C.textMuted,letterSpacing:".5px",textTransform:"uppercase",marginBottom:7}}>{label}</div>
        <div style={{fontSize:26,fontWeight:700}}>{value}</div>
        {sub&&<div style={{fontSize:11,color:C.textMuted,marginTop:3}}>{sub}</div>}
      </div>
      {icon&&<div style={{width:40,height:40,borderRadius:10,background:color+"18",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18}}>{icon}</div>}
    </div>
  </Card>
);
const RichBar = () => (
  <div style={{display:"flex",gap:3,padding:"5px 9px",background:"#F8FAFC",borderBottom:`1px solid ${C.border}`,borderRadius:"8px 8px 0 0",flexWrap:"wrap"}}>
    {[["B"],["I"],["U"],["|"],["x²"],["x₂"],["|"],["√"],["∑"],["∫"],["π"],["≥"],["≤"],["≠"],["|"],["📷"],["🔢"]].map((it,i)=>
      it[0]==="|"?<div key={i} style={{width:1,background:C.border,margin:"0 2px"}}/>:
      <button key={i} style={{padding:"3px 6px",borderRadius:5,border:`1px solid ${C.border}`,background:C.surface,fontSize:it[0].length>1?11:13,fontWeight:600,cursor:"pointer",minWidth:25,color:C.text}} onMouseEnter={e=>e.currentTarget.style.background=C.accentLight} onMouseLeave={e=>e.currentTarget.style.background=C.surface}>{it[0]}</button>
    )}
  </div>
);
const RichArea = ({value,onChange,placeholder,minHeight=90}) => (
  <div>
    <RichBar/>
    <textarea value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}
      style={{width:"100%",padding:"9px 12px",borderRadius:"0 0 8px 8px",border:`1px solid ${C.border}`,borderTop:"none",fontSize:13,minHeight,resize:"vertical",outline:"none",fontFamily:"Sora,sans-serif",lineHeight:1.7}}/>
  </div>
);

// ── Data ──────────────────────────────────────────────────────────────────────
const STUDENTS = [
  {id:"ST001",name:"Amara Okonkwo",   class:"JSS 3A",gpa:3.7,fees:"Paid",  avatar:"AO"},
  {id:"ST002",name:"Kofi Mensah",     class:"SSS 2B",gpa:3.2,fees:"Owing", avatar:"KM"},
  {id:"ST003",name:"Fatima Al-Hassan",class:"JSS 1C",gpa:3.9,fees:"Paid",  avatar:"FA"},
  {id:"ST004",name:"David Nwachukwu", class:"SSS 3A",gpa:2.8,fees:"Owing", avatar:"DN"},
  {id:"ST005",name:"Chidinma Eze",    class:"JSS 2B",gpa:4.0,fees:"Paid",  avatar:"CE"},
  {id:"ST006",name:"Ibrahim Musa",    class:"SSS 1A",gpa:3.5,fees:"Paid",  avatar:"IM"},
];
const STAFF = [
  {id:"TC001",name:"Mrs. Blessing Adeyemi",subject:"Mathematics",   dept:"Sciences",  status:"Active"},
  {id:"TC002",name:"Mr. Charles Osei",     subject:"English Language",dept:"Languages",status:"Active"},
  {id:"TC003",name:"Ms. Ngozi Ike",        subject:"Biology",        dept:"Sciences",  status:"On Leave"},
  {id:"TC004",name:"Mr. Yusuf Abdullahi",  subject:"History",        dept:"Humanities",status:"Active"},
];
const SUBJECTS  = ["Mathematics","English Language","Biology","Physics","Chemistry","History","Geography","Agricultural Science","Civic Education","Computer Studies"];
const CLASSES   = ["JSS 1A","JSS 1B","JSS 2A","JSS 2B","JSS 3A","JSS 3B","SSS 1A","SSS 1B","SSS 2A","SSS 2B","SSS 3A","SSS 3B"];
const DAYS      = ["Monday","Tuesday","Wednesday","Thursday","Friday"];
const BRANCHES=[{id:"B001",name:"Greenfield Academy – Lekki",students:1284,staff:68,active:true},{id:"B002",name:"Greenfield Academy – Surulere",students:890,staff:52,active:true},{id:"B003",name:"Greenfield Academy – Abuja",students:640,staff:41,active:false}];

// ── Sidebar ───────────────────────────────────────────────────────────────────
const NAV=[
  {id:"dashboard", label:"Dashboard",        icon:"🏠",group:"main"},
  {id:"students",  label:"Students",          icon:"👨‍🎓",group:"academic"},
  {id:"staff",     label:"Staff",             icon:"👩‍🏫",group:"academic"},
  {id:"attendance",label:"Attendance",        icon:"✅",group:"academic"},
  {id:"grades",    label:"Grades",            icon:"📊",group:"academic"},
  {id:"timetable", label:"Timetable",         icon:"📅",group:"academic"},
  {id:"cbt",       label:"CBT Exams",         icon:"💻",group:"exams"},
  {id:"cbt-create",label:"Create Exam",       icon:"✏️",group:"exams"},
  {id:"cbt-take",  label:"Take Exam",         icon:"📝",group:"exams"},
  {id:"ai-tools",  label:"AI Teaching Tools", icon:"🤖",group:"ai"},
  {id:"fees",      label:"Fees & Finance",    icon:"💳",group:"admin"},
  {id:"messaging", label:"Messaging",         icon:"💬",group:"admin"},
  {id:"hostel",    label:"Hostel",            icon:"🏠",group:"admin"},
  {id:"inventory", label:"Inventory",         icon:"📦",group:"admin"},
  {id:"library",   label:"Library",           icon:"📚",group:"admin"},
  {id:"settings",  label:"Settings",          icon:"⚙️",group:"admin"},
  {id:"admissions",   label:"Admissions",        icon:"📋",group:"enroll"},
  {id:"academic-mgmt",label:"Academic Mgmt",     icon:"📚",group:"enroll"},
  {id:"student-extras",label:"Student Records",  icon:"📂",group:"enroll"},
  {id:"transport",    label:"Transport",          icon:"🚌",group:"ops"},
  {id:"certificates", label:"Certificates & IDs", icon:"🪪",group:"ops"},
  {id:"multi-branch", label:"Multi-Branch",       icon:"🏫",group:"ops"},
  {id:"cms",          label:"Website & CMS",      icon:"🌐",group:"ops"},
  {id:"hr",           label:"HR Module",          icon:"👥",group:"ops"},
  {id:"cctv",         label:"CCTV Security",      icon:"📹",group:"ops"},
  {id:"online-learning",label:"Online Assignments",  icon:"📝",group:"learning"},
  {id:"communications",label:"Communications",    icon:"📱",group:"learning"},
  {id:"analytics",    label:"Analytics",          icon:"📈",group:"learning"},
];
const GROUPS={main:"Main",academic:"Academics",exams:"Examinations",ai:"AI Tools",admin:"Administration",enroll:"Enrollment",ops:"Operations",learning:"Learning"};

// Track a mobile viewport (drawer nav, compact chrome, single-column layouts).
const useIsMobile = (bp = 768) => {
  const [m, setM] = useState(typeof window !== "undefined" ? window.innerWidth <= bp : false);
  useEffect(() => {
    const on = () => setM(window.innerWidth <= bp);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [bp]);
  return m;
};

const Sidebar = ({active,onNav,collapsed,setCollapsed,school,isMobile,mobileOpen,onClose,allowed}) => {
  const nav = allowed ? NAV.filter(n=>allowed.has(n.id)) : NAV;
  const groups=[...new Set(nav.map(n=>n.group))];
  const collapsedUI = !isMobile && collapsed;   // drawer always shows full labels
  const asideStyle = isMobile
    ? {width:C.sidebarW,background:C.navy,display:"flex",flexDirection:"column",position:"fixed",top:0,left:0,height:"100vh",zIndex:1200,overflowY:"auto",overflowX:"hidden",transform:mobileOpen?"translateX(0)":"translateX(-100%)",transition:"transform .25s",boxShadow:mobileOpen?"0 0 40px rgba(0,0,0,.45)":"none"}
    : {width:collapsedUI?64:C.sidebarW,minHeight:"100vh",background:C.navy,display:"flex",flexDirection:"column",transition:"width .25s",flexShrink:0,position:"sticky",top:0,height:"100vh",overflowY:"auto",overflowX:"hidden"};
  return (
    <>
    {isMobile && mobileOpen && <div className="no-print" onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,.5)",zIndex:1150}}/>}
    <aside className="no-print" style={asideStyle}>
      <div style={{padding:"18px 14px 14px",display:"flex",alignItems:"center",gap:10,borderBottom:`1px solid ${C.navyLight}`}}>
        <div style={{width:32,height:32,borderRadius:9,background:school?.logo_url?"#fff":C.accent,display:"flex",alignItems:"center",justifyContent:"center",fontSize:17,flexShrink:0,overflow:"hidden"}}>
          {school?.logo_url ? <img src={school.logo_url} alt="" style={{width:"100%",height:"100%",objectFit:"contain"}}/> : "⚡"}
        </div>
        {!collapsedUI&&<span style={{color:"#fff",fontWeight:700,fontSize:15,letterSpacing:"-.3px",flex:1,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{school?.name || "LearnersForge"}</span>}
        {isMobile&&<button onClick={onClose} aria-label="Close menu" style={{background:"transparent",border:"none",color:"#8DA4C0",fontSize:20,cursor:"pointer",lineHeight:1}}>×</button>}
      </div>
      <nav style={{flex:1,padding:"10px 8px"}}>
        {groups.map(g=>{
          const items=nav.filter(n=>n.group===g);
          return (
            <div key={g} style={{marginBottom:18}}>
              {!collapsedUI&&<div style={{fontSize:9,fontWeight:700,color:"#4B6080",letterSpacing:"1.2px",textTransform:"uppercase",padding:"0 8px 6px"}}>{GROUPS[g]}</div>}
              {items.map(item=>(
                <button key={item.id} onClick={()=>onNav(item.id)}
                  style={{width:"100%",display:"flex",alignItems:"center",gap:collapsedUI?0:9,padding:collapsedUI?"8px 0":"8px 10px",justifyContent:collapsedUI?"center":"flex-start",borderRadius:9,border:"none",cursor:"pointer",background:active===item.id?C.accent+"22":"transparent",color:active===item.id?C.accent:"#8DA4C0",fontSize:12,fontWeight:active===item.id?600:400,transition:"all .15s",marginBottom:1}}
                  onMouseEnter={e=>{if(active!==item.id){e.currentTarget.style.background="#1A2E4540";e.currentTarget.style.color="#C8D8E8";}}}
                  onMouseLeave={e=>{if(active!==item.id){e.currentTarget.style.background="transparent";e.currentTarget.style.color="#8DA4C0";}}}
                >
                  <span style={{fontSize:15}}>{item.icon}</span>
                  {!collapsedUI&&<span>{item.label}</span>}
                  {!collapsedUI&&active===item.id&&<div style={{marginLeft:"auto",width:5,height:5,borderRadius:"50%",background:C.accent}}/>}
                </button>
              ))}
            </div>
          );
        })}
      </nav>
      {!isMobile&&(
        <button onClick={()=>setCollapsed(!collapsed)} style={{padding:"12px 14px",background:"transparent",border:"none",color:"#4B6080",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:collapsed?"center":"flex-start",gap:8,fontSize:11,borderTop:`1px solid ${C.navyLight}`}}>
          <span style={{fontSize:15}}>{collapsed?"→":"←"}</span>{!collapsed&&"Collapse"}
        </button>
      )}
    </aside>
    </>
  );
};

// ── Topbar ────────────────────────────────────────────────────────────────────
const TITLES={dashboard:"Dashboard",students:"Student Management",staff:"Staff Management",attendance:"Attendance",grades:"Grades & Report Cards",timetable:"Timetable",cbt:"CBT Exams","cbt-create":"Create Exam","cbt-take":"Take Exam","ai-tools":"AI Teaching Tools",fees:"Fees & Finance",messaging:"Messaging",hostel:"Hostel Management",inventory:"Inventory",library:"Library Management",settings:"Settings","admissions":"Admissions & Enrollment","academic-mgmt":"Academic Management","student-extras":"Student Records","transport":"Transport Management","certificates":"Certificates & ID Cards","multi-branch":"Multi-Branch Management","cms":"Website & CMS","hr":"HR Module","online-learning":"Online Assignments","communications":"Communications","analytics":"Reports & Analytics"};
// Friendly labels for the role stored on the user record.
const ROLE_LABELS={super_admin:"Super Admin",school_admin:"Administrator",teacher:"Teacher",student:"Student",parent:"Parent",accountant:"Accountant"};
const Topbar = ({page,onNav,onLogout,school,user,isMobile,onMenu}) => {
  const fullName=[user?.first_name,user?.last_name].filter(Boolean).join(" ").trim()
              || user?.name || user?.email || "User";
  const initials=((user?.first_name?.[0]||fullName?.[0]||"") + (user?.last_name?.[0]||"")).toUpperCase() || "U";
  const roleLabel=ROLE_LABELS[user?.role] || school?.name || "—";
  return (
  <header className="no-print" style={{background:C.surface,borderBottom:`1px solid ${C.border}`,padding:isMobile?"0 12px":"0 24px",height:60,display:"flex",alignItems:"center",justifyContent:"space-between",position:"sticky",top:0,zIndex:10,gap:8}}>
    <div style={{display:"flex",alignItems:"center",gap:10,minWidth:0}}>
      {isMobile&&<button onClick={onMenu} aria-label="Open menu" style={{background:"#F1F5F9",border:"none",borderRadius:8,padding:"7px 11px",fontSize:16,color:C.textMid,cursor:"pointer",lineHeight:1,flexShrink:0}}>☰</button>}
      <div style={{minWidth:0}}>
        <h1 style={{fontSize:isMobile?14:16,fontWeight:700,color:C.text,margin:0,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{TITLES[page]||page}</h1>
        {!isMobile&&<div style={{fontSize:10,color:C.textMuted}}>2025/2026 · 2nd Term</div>}
      </div>
    </div>
    <div style={{display:"flex",alignItems:"center",gap:isMobile?6:12,flexShrink:0}}>
      <button style={{background:"#F1F5F9",border:"none",borderRadius:8,padding:"6px 12px",fontSize:12,color:C.textMid,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
        🔔<span style={{background:C.coral,color:"#fff",borderRadius:"50%",width:14,height:14,fontSize:9,display:"flex",alignItems:"center",justifyContent:"center"}}>3</span>
      </button>
      <div onClick={()=>onNav("settings")} style={{display:"flex",alignItems:"center",gap:9,cursor:"pointer",padding:"4px 10px",borderRadius:8,transition:"background .15s"}} onMouseEnter={e=>e.currentTarget.style.background="#F1F5F9"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
        <Avatar initials={initials} size={30} color={C.accent}/>
        {!isMobile&&<div style={{lineHeight:1.3}}>
          <div style={{fontSize:12,fontWeight:600}}>{fullName}</div>
          <div style={{fontSize:10,color:C.textMuted}}>{roleLabel}</div>
        </div>}
      </div>
      <button onClick={onLogout} title="Log out" style={{background:"transparent",border:`1px solid ${C.border}`,borderRadius:8,padding:"6px 11px",fontSize:12,color:C.textMid,cursor:"pointer",fontFamily:"Sora,sans-serif"}} onMouseEnter={e=>{e.currentTarget.style.background=C.coralLight;e.currentTarget.style.color=C.coral;e.currentTarget.style.borderColor=C.coral+"55";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.color=C.textMid;e.currentTarget.style.borderColor=C.border;}}>↪{isMobile?"":" Logout"}</button>
    </div>
  </header>
  );
};

// ── Dashboard ─────────────────────────────────────────────────────────────────
const Dashboard = ({onNav}) => {
  const [students,setStudents]=useState([]);
  const [studentsLoading,setStudentsLoading]=useState(true);
  const [stats,setStats]=useState(null);

  useEffect(()=>{
    let cancelled=false;
    getDashboard()
      .then(res=>{ if(!cancelled) setStats(res?.data ?? res ?? null); })
      .catch(()=>{ if(!cancelled) setStats(null); });
    return ()=>{ cancelled=true; };
  },[]);

  useEffect(()=>{
    let cancelled=false;
    setStudentsLoading(true);
    getStudents()
      .then(res=>{
        if(cancelled) return;
        const list = Array.isArray(res) ? res
                   : Array.isArray(res?.data?.students) ? res.data.students
                   : Array.isArray(res?.data) ? res.data
                   : Array.isArray(res?.students) ? res.students
                   : [];
        setStudents(list.map(normStudent));
      })
      .catch(()=>{ if(!cancelled) setStudents([]); })
      .finally(()=>{ if(!cancelled) setStudentsLoading(false); });
    return ()=>{ cancelled=true; };
  },[]);

  return (
  <div className="fi">
    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:14,marginBottom:18}}>
      <StatCard label="Total Students" value={stats ? fmtNum(stats.total_students) : "—"} sub="Enrolled"          color={C.accent} icon="👨‍🎓"/>
      <StatCard label="Teaching Staff" value={stats ? fmtNum(stats.total_staff) : "—"}    sub="Active"            color={C.sky}    icon="👩‍🏫"/>
      <StatCard label="Present Today"  value={stats ? fmtNum(stats.today_present) : "—"}   sub="Marked present"    color={C.amber}  icon="✅"/>
      <StatCard label="Fees Collected" value={stats ? fmtNaira(stats.fees_collected) : "—"} sub={stats ? `${fmtNaira(stats.fees_outstanding)} outstanding` : ""} color={C.purple} icon="💳"/>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"2fr 1fr",gap:14,marginBottom:14}}>
      <Card>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
          <div style={{fontSize:13,fontWeight:700}}>Weekly Attendance</div><Badge color="green">This Week</Badge>
        </div>
        <div style={{display:"flex",alignItems:"flex-end",gap:8,height:88}}>
          {(stats?.attendance_week?.length ? stats.attendance_week : [{day:"M",rate:0},{day:"T",rate:0},{day:"W",rate:0},{day:"T",rate:0},{day:"F",rate:0}]).map((d,i)=>(
            <div key={i} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:4}}>
              <div style={{fontSize:10,fontWeight:600,color:C.textMid}}>{d.rate}%</div>
              <div style={{width:"100%",background:C.accent,borderRadius:"4px 4px 0 0",height:Math.max(2,d.rate*.72)}}/>
              <div style={{fontSize:9,color:C.textMuted}}>{d.day}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <div style={{fontSize:13,fontWeight:700,marginBottom:12}}>Active Exams</div>
        {!stats?.active_exams?.length ? (
          <div style={{padding:"18px 0",textAlign:"center",fontSize:11,color:C.textMuted}}>No active exams.</div>
        ) : stats.active_exams.map(e=>{
          const label=(e.status||"").charAt(0).toUpperCase()+(e.status||"").slice(1);
          return (
          <div key={e.id} onClick={()=>onNav("cbt")} style={{padding:"8px 0",borderBottom:`1px solid ${C.border}`,cursor:"pointer"}}>
            <div style={{fontSize:12,fontWeight:600}}>{e.title}</div>
            <div style={{display:"flex",justifyContent:"space-between",marginTop:3}}>
              <span style={{fontSize:10,color:C.textMuted}}>{e.exam_type||"Exam"}</span>
              <Badge color={e.status==="active"?"green":e.status==="draft"?"amber":"gray"} size="sm">{label}</Badge>
            </div>
          </div>
          );
        })}
        <Btn onClick={()=>onNav("cbt")} variant="ghost" size="sm" style={{marginTop:8,color:C.accent}}>View all →</Btn>
      </Card>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
      <Card>
        <div style={{fontSize:13,fontWeight:700,marginBottom:12}}>Recent Students</div>
        {studentsLoading ? (
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",padding:"24px 0",gap:10}}>
            <div style={{width:20,height:20,borderRadius:"50%",border:`2.5px solid ${C.border}`,borderTopColor:C.accent,animation:"spin .8s linear infinite"}}/>
            <span style={{fontSize:11,color:C.textMuted}}>Loading students…</span>
          </div>
        ) : students.length === 0 ? (
          <div style={{padding:"18px 0",textAlign:"center",fontSize:11,color:C.textMuted}}>No students yet.</div>
        ) : students.slice(0,4).map(s=>(
          <div key={s.id} onClick={()=>onNav("students")} style={{display:"flex",alignItems:"center",gap:9,padding:"7px 0",borderBottom:`1px solid ${C.border}`,cursor:"pointer"}}>
            <Avatar initials={s.avatar} size={28} color={C.accent}/>
            <div style={{flex:1}}><div style={{fontSize:12,fontWeight:600}}>{s.name}</div><div style={{fontSize:10,color:C.textMuted}}>{s.class}</div></div>
            <Badge color={s.fees==="Paid"?"green":"red"} size="sm">{s.fees}</Badge>
          </div>
        ))}
      </Card>
      <Card>
        <div style={{fontSize:13,fontWeight:700,marginBottom:12}}>Quick Actions</div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
          {[["✏️","Create Exam","cbt-create"],["🤖","AI Questions","ai-tools"],["✅","Attendance","attendance"],["📊","Grades","grades"],["💬","Message","messaging"],["💳","Payments","fees"]].map(([ic,lb,pg])=>(
            <button key={lb} onClick={()=>onNav(pg)} style={{padding:"10px",borderRadius:9,border:`1px solid ${C.border}`,background:C.surface,color:C.text,cursor:"pointer",display:"flex",alignItems:"center",gap:7,fontSize:12,fontWeight:500,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background=C.accentLight;e.currentTarget.style.borderColor=C.accent;}} onMouseLeave={e=>{e.currentTarget.style.background=C.surface;e.currentTarget.style.borderColor=C.border;}}>
              <span style={{fontSize:16}}>{ic}</span>{lb}
            </button>
          ))}
        </div>
      </Card>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginTop:14}}>
      <Card>
        <div style={{fontSize:13,fontWeight:700,marginBottom:12}}>Recent Alerts</div>
        {!stats?.recent_alerts?.length ? (
          <div style={{padding:"18px 0",textAlign:"center",fontSize:11,color:C.textMuted}}>No alerts.</div>
        ) : stats.recent_alerts.map(a=>(
          <div key={a.id} style={{display:"flex",alignItems:"flex-start",gap:9,padding:"8px 0",borderBottom:`1px solid ${C.border}`}}>
            <span style={{fontSize:15}}>🔔</span>
            <div style={{flex:1}}>
              <div style={{fontSize:12,fontWeight:600}}>{a.title||a.type||"Notification"}</div>
              {a.message && <div style={{fontSize:10,color:C.textMuted,marginTop:2}}>{a.message}</div>}
            </div>
          </div>
        ))}
      </Card>
      <Card>
        <div style={{fontSize:13,fontWeight:700,marginBottom:12}}>Low Inventory</div>
        {!stats?.low_inventory?.length ? (
          <div style={{padding:"18px 0",textAlign:"center",fontSize:11,color:C.textMuted}}>All items in stock.</div>
        ) : stats.low_inventory.map(it=>(
          <div key={it.id} onClick={()=>onNav("inventory")} style={{display:"flex",alignItems:"center",gap:9,padding:"8px 0",borderBottom:`1px solid ${C.border}`,cursor:"pointer"}}>
            <span style={{fontSize:15}}>📦</span>
            <div style={{flex:1,fontSize:12,fontWeight:600}}>{it.name}</div>
            <Badge color={it.qty<=0?"red":"amber"} size="sm">{fmtNum(it.qty)}{it.unit?` ${it.unit}`:""} left</Badge>
          </div>
        ))}
      </Card>
    </div>
  </div>
  );
};

// ── Add Student modal ───────────────────────────────────────────────────────
const AddStudentModal = ({ onClose, onCreated, edit }) => {
  const isEdit = !!edit;
  const empty = { first_name:"", last_name:"", email:"", phone:"", gender:"",
                  date_of_birth:"", class_id:"", guardian_name:"", guardian_phone:"",
                  guardian_email:"", guardian_address:"", admission_number:"",
                  student_id:"", medical_notes:"", previous_school:"", password:"" };
  const [form,setForm]=useState(empty);
  const [classes,setClasses]=useState([]);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState(null);
  // Email is auto-generated from the Student ID until the admin edits it by hand.
  // In edit mode the existing email is kept, so treat it as already "touched".
  const [emailTouched,setEmailTouched]=useState(isEdit);
  const set=(k)=>(v)=>setForm(p=>({...p,[k]:v}));

  // The school's email domain for auto-generated student emails: derived from the
  // portal host (portal.<domain> -> <domain>), matching the backend's rule.
  const emailDomain = useMemo(() => {
    let h = (typeof window !== "undefined" ? window.location.hostname : "").toLowerCase().replace(/^(www|portal|api)\./, "");
    if (!h || h === "localhost" || h.startsWith("127.")) h = "learnersforge.ng";
    return h;
  }, []);
  const emailFromSid = (sid) => {
    const local = String(sid || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
    return local ? `${local}@${emailDomain}` : "";
  };
  // Typing a Student ID auto-fills the email (unless the admin edited it).
  const onStudentId = (v) => setForm(p => ({ ...p, student_id: v,
    ...(!emailTouched ? { email: emailFromSid(v) } : {}) }));
  const onEmail = (v) => { setEmailTouched(true); set("email")(v); };

  // Edit mode: pull the full record and prefill.
  useEffect(()=>{
    if(!isEdit) return;
    let cancelled=false;
    getStudent(edit.id).then(res=>{
      if(cancelled) return;
      const s = res?.data ?? res ?? {};
      setForm(p=>({ ...p,
        first_name:s.first_name||"", last_name:s.last_name||"", email:s.email||"", phone:s.phone||"",
        gender:s.gender||"", date_of_birth:(s.date_of_birth||"").slice(0,10), class_id:s.class_id?String(s.class_id):"",
        guardian_name:s.guardian_name||"", guardian_phone:s.guardian_phone||"", guardian_email:s.guardian_email||"",
        guardian_address:s.guardian_address||"", admission_number:s.admission_number||"", student_id:s.student_id||"",
        medical_notes:s.medical_notes||"", previous_school:s.previous_school||"", password:"" }));
    }).catch(()=>{});
    return ()=>{ cancelled=true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[isEdit]);

  useEffect(()=>{
    let cancelled=false;
    getClasses()
      .then(res=>{
        if(cancelled) return;
        const list = Array.isArray(res) ? res
                   : Array.isArray(res?.data) ? res.data
                   : Array.isArray(res?.classes) ? res.classes
                   : [];
        setClasses(list);
        // default to first class so class_id is never empty on submit
        if(list.length && !form.class_id) setForm(p=>({...p,class_id:String(list[0].id)}));
      })
      .catch(()=>{ if(!cancelled) setClasses([]); });
    return ()=>{ cancelled=true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  const submit=async()=>{
    if(!form.first_name.trim()||!form.last_name.trim()){ setError("First and last name are required."); return; }
    if(!form.class_id){ setError("Please select a class."); return; }
    setSaving(true); setError(null);
    try{
      const payload={ ...form, class_id:Number(form.class_id) };
      if(!payload.password) delete payload.password;   // keep current password when blank
      if(isEdit){ await updateStudent(edit.id, payload); onCreated(); }
      else { const res = await createStudent(payload); onCreated(res?.data ?? res ?? {}); }
    }catch(err){
      setError(err?.message || err?.data?.error || err?.data?.message || `Failed to ${isEdit?"update":"create"} student.`);
      setSaving(false);
    }
  };

  const classOpts = [
    { value:"", label:"Select class…" },
    ...classes.map(c=>({ value:String(c.id), label:c.name })),
  ];

  return (
    <Modal title={isEdit?"Edit Student":"Add Student"} onClose={saving?()=>{}:onClose} width={620}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
        <Input label="First Name"  value={form.first_name}    onChange={set("first_name")}    placeholder="e.g. Chidi"/>
        <Input label="Last Name"   value={form.last_name}     onChange={set("last_name")}     placeholder="e.g. Okonkwo"/>
        <Input label="Email"       value={form.email}         onChange={onEmail}             placeholder="Auto-generated from Student ID" type="email"/>
        <Input label="Phone"       value={form.phone}         onChange={set("phone")}         placeholder="+234 …"/>
        <Sel   label="Gender"      value={form.gender}        onChange={set("gender")}        options={[{value:"",label:"Select…"},{value:"male",label:"Male"},{value:"female",label:"Female"}]}/>
        <Input label="Date of Birth" value={form.date_of_birth} onChange={set("date_of_birth")} type="date"/>
        <Sel   label="Class"       value={form.class_id}      onChange={set("class_id")}      options={classOpts}/>
        <Input label="Guardian Name"  value={form.guardian_name}  onChange={set("guardian_name")}  placeholder="Parent / guardian"/>
        <Input label="Guardian Phone" value={form.guardian_phone} onChange={set("guardian_phone")} placeholder="+234 …"/>
        <Input label="Guardian Email" value={form.guardian_email} onChange={set("guardian_email")} placeholder="guardian@example.com" type="email"/>
        <Input label="Guardian Address" value={form.guardian_address} onChange={set("guardian_address")} placeholder="Home address" style={{gridColumn:"1 / -1"}}/>
        <Input label="Admission Number" value={form.admission_number} onChange={set("admission_number")} placeholder="Auto-generated if blank"/>
        <Input label="Student ID"     value={form.student_id}      onChange={onStudentId}           placeholder="Auto-generated if blank"/>
        <Input label="Previous School" value={form.previous_school} onChange={set("previous_school")} placeholder="Former school (optional)" style={{gridColumn:"1 / -1"}}/>
        <Input label="Medical Notes"  value={form.medical_notes}   onChange={set("medical_notes")}   placeholder="Allergies, conditions… (optional)" style={{gridColumn:"1 / -1"}}/>
        <Input label="Password" value={form.password} onChange={set("password")} type="password"
               placeholder={isEdit?"Leave blank to keep current":"Default: password123"} style={{gridColumn:"1 / -1"}}/>
      </div>
      {error && <div style={{marginTop:14,padding:"9px 12px",borderRadius:8,background:C.coralLight||"#FEE2E2",color:C.coral,fontSize:12,fontWeight:600}}>{error}</div>}
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:18}}>
        <Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn>
        <Btn variant="primary" onClick={submit} disabled={saving}>{saving?"Saving…":(isEdit?"Save Changes":"Create Student")}</Btn>
      </div>
    </Modal>
  );
};

// ── Import students ─────────────────────────────────────────────────────────
// Split a combined class name ("JSS 3A") into form ("JSS 3") + arm ("A").
const splitClassName = (name = "") => {
  const m = name.trim().match(/^(.*?)[\s-]*([A-Za-z])$/);
  if (m && /\d/.test(m[1])) return { form: m[1].trim(), arm: m[2].toUpperCase() };
  return { form: name.trim(), arm: "" };
};

// Minimal RFC-4180-ish CSV parser (handles quoted fields, commas, escaped quotes).
const parseCSV = (text) => {
  const rows = []; let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ""; }
    else if (c === '\r') { /* skip */ }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(cell => (cell || "").trim() !== ""));
};

// Read a CSV or Excel file into an array-of-arrays (first row = headers).
// Supports .csv/.txt (parsed directly) and .xlsx/.xls (via SheetJS, lazy-loaded).
const readSheet = async (file) => {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (ext === "csv" || ext === "txt") return parseCSV(await file.text());
  const mod  = await import("xlsx");                        // lazy — only loaded for real spreadsheets
  const XLSX = mod?.read ? mod : (mod?.default || mod);     // CJS/ESM interop guard
  if (!XLSX?.read) throw new Error("Excel support failed to load. Please retry, or save the file as CSV.");
  const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) throw new Error("That workbook has no readable sheet. Check the file and try again.");
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" })
    .filter(r => r.some(cell => String(cell ?? "").trim() !== ""));
};

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
const FIELD_ALIASES = {
  name:             ["student name", "name", "full name", "fullname", "students name"],
  first_name:       ["first name", "firstname", "given name"],
  last_name:        ["last name", "lastname", "surname", "family name"],
  admission_number: ["admission no", "admission number", "adm no", "admno"],
  guardian_name:    ["father name", "guardian name", "parent name", "fathers name", "mother name", "guardian", "parent"],
  date_of_birth:    ["date of birth", "dob", "birth date", "birthdate"],
  gender:           ["gender", "sex"],
  phone:            ["mobile number", "phone", "mobile", "phone number", "contact", "mobile no"],
};
const headerToField = (h) => {
  const n = norm(h);
  for (const [field, aliases] of Object.entries(FIELD_ALIASES)) if (aliases.includes(n)) return field;
  return null;
};

// Turn a sheet (array-of-arrays) into normalised student rows.
const mapSheetRows = (aoa) => {
  if (!aoa.length) return [];
  const cols = aoa[0].map(headerToField);
  return aoa.slice(1).map(cells => {
    const o = {};
    cols.forEach((f, i) => { if (f) o[f] = String(cells[i] ?? "").trim(); });
    if (!o.first_name && o.name) {
      const parts = o.name.split(/\s+/).filter(Boolean);
      o.first_name = parts.shift() || "";
      o.last_name = parts.join(" ");
    }
    o.name = o.name || [o.first_name, o.last_name].filter(Boolean).join(" ");
    return o;
  }).filter(o => o.name || o.first_name);
};

// Generic version of the above for any alias map (used by staff import).
const headerToFieldWith = (aliasMap, h) => {
  const n = norm(h);
  for (const [field, aliases] of Object.entries(aliasMap)) if (aliases.includes(n)) return field;
  return null;
};
const mapRowsWith = (aoa, aliasMap) => {
  if (!aoa.length) return [];
  const cols = aoa[0].map(h => headerToFieldWith(aliasMap, h));
  return aoa.slice(1).map(cells => {
    const o = {};
    cols.forEach((f, i) => { if (f) o[f] = String(cells[i] ?? "").trim(); });
    if (!o.first_name && o.name) {
      const parts = o.name.split(/\s+/).filter(Boolean);
      o.first_name = parts.shift() || "";
      o.last_name = parts.join(" ");
    }
    o.name = o.name || [o.first_name, o.last_name].filter(Boolean).join(" ");
    return o;
  }).filter(o => o.name || o.first_name);
};

// Trigger a CSV download from an array-of-arrays (used for import templates).
const downloadCsv = (filename, rows) => {
  const csv = rows.map(r => r.map(c => {
    const s = String(c ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const STUDENT_TEMPLATE = [
  ["Student Name", "Admission No", "Date of Birth", "Gender", "Guardian Name", "Phone"],
  ["John Doe", "GFA/2026/001", "2012-05-14", "Male", "Mr. Doe", "08030000000"],
];
const STAFF_TEMPLATE = [
  ["Staff ID", "Name", "Email", "Role", "Designation", "Department", "Phone"],
  ["10001", "Jane Doe", "jane.doe@school.edu", "Teacher", "Class Teacher", "Secondary School Staff", "08030000000"],
  ["10002", "John Bello", "john.bello@school.edu", "Accountant", "Bursar", "Administration", "08040000000"],
];

const STAFF_ALIASES = {
  name:          ["staff name", "name", "full name", "fullname", "teacher name"],
  first_name:    ["first name", "firstname", "given name"],
  last_name:     ["last name", "lastname", "surname", "family name"],
  email:         ["email", "email address", "e mail", "mail"],
  phone:         ["phone", "mobile", "mobile number", "phone number", "contact", "mobile no"],
  gender:        ["gender", "sex"],
  role:          ["role", "user role", "system role", "access", "staff type", "category"],
  department:    ["department", "dept", "unit"],
  designation:   ["designation", "title", "position", "job title", "rank"],
  qualification: ["qualification", "qualifications", "degree", "education"],
  hire_date:     ["hire date", "date joined", "employment date", "date of employment", "start date", "date hired"],
  staff_id:      ["staff id", "staff no", "staff number", "employee id", "emp id"],
};

const ImportStudentsModal = ({ onClose, onImported }) => {
  const [classes, setClasses]   = useState([]);
  const [form, setForm]         = useState("");
  const [arm, setArm]           = useState("");
  const [rows, setRows]         = useState([]);
  const [fileName, setFileName] = useState("");
  const [error, setError]       = useState(null);
  const [busy, setBusy]         = useState(false);
  const [result, setResult]     = useState(null);

  useEffect(() => {
    let cancelled = false;
    getClasses().then(res => {
      if (cancelled) return;
      const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setClasses(list);
    }).catch(() => { if (!cancelled) setClasses([]); });
    return () => { cancelled = true; };
  }, []);

  const parsed  = classes.map(c => ({ ...c, ...splitClassName(c.name) }));
  const forms   = [...new Set(parsed.map(c => c.form))];
  const arms    = parsed.filter(c => c.form === form).map(c => c.arm);
  const classId = parsed.find(c => c.form === form && c.arm === arm)?.id ?? null;

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null); setResult(null); setFileName(file.name);
    try {
      const aoa = await readSheet(file);
      const mapped = mapSheetRows(aoa);
      if (!mapped.length) {
        const hdrs = (aoa[0] || []).map(h => String(h ?? "").trim()).filter(Boolean).join(", ");
        setError(`No student rows found. Detected headers: ${hdrs || "none"}. The first row must include a "Student Name" (or "First Name"/"Last Name") column.`);
        setRows([]); return;
      }
      setRows(mapped);
    } catch (err) {
      setRows([]);
      setError(err?.message || "Could not read that file. Please upload a .csv, .xlsx or .xls file.");
    }
  };

  const doImport = async () => {
    if (!classId) { setError("Please select a class and arm."); return; }
    if (!rows.length) { setError("Please choose a file with at least one student."); return; }
    setBusy(true); setError(null);
    try {
      const res = await importStudents(classId, rows);
      setResult(res?.data ?? { created: 0, failed: 0, errors: [] });
    } catch (err) {
      setError(err?.message || err?.data?.error || "Import failed.");
    } finally { setBusy(false); }
  };

  return (
    <Modal title="📥 Import Students" onClose={busy ? () => {} : onClose} width={720}>
      {result ? (
        <div>
          <div style={{ padding:"16px", borderRadius:10, background:C.accentLight, border:`1px solid ${C.accent}33`, marginBottom:14 }}>
            <div style={{ fontSize:15, fontWeight:800, color:C.accentDark }}>✅ {result.created} student{result.created === 1 ? "" : "s"} imported</div>
            {result.failed > 0 && <div style={{ fontSize:12, color:C.coral, fontWeight:600, marginTop:4 }}>{result.failed} row{result.failed === 1 ? "" : "s"} skipped</div>}
          </div>
          {result.errors?.length > 0 && (
            <div style={{ maxHeight:200, overflowY:"auto", border:`1px solid ${C.border}`, borderRadius:8, marginBottom:14 }}>
              <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
                <thead><tr style={{ background:"#F8FAFC" }}>{["Row","Name","Reason"].map(h => <th key={h} style={{ padding:"7px 10px", textAlign:"left", fontSize:10, color:C.textMuted, textTransform:"uppercase" }}>{h}</th>)}</tr></thead>
                <tbody>
                  {result.errors.map((er, i) => (
                    <tr key={i} style={{ borderTop:`1px solid ${C.border}` }}>
                      <td style={{ padding:"6px 10px", color:C.textMuted }}>{er.row}</td>
                      <td style={{ padding:"6px 10px" }}>{er.name || "—"}</td>
                      <td style={{ padding:"6px 10px", color:C.coral }}>{er.error}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div style={{ display:"flex", justifyContent:"flex-end" }}>
            <Btn variant="primary" onClick={onImported}>Done</Btn>
          </div>
        </div>
      ) : (
        <div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14, marginBottom:14 }}>
            <Sel label="Class" value={form} onChange={v => { setForm(v); setArm(""); }}
                 options={[{ value:"", label:"Select class…" }, ...forms.map(f => ({ value:f, label:f }))]}/>
            <Sel label="Arm" value={arm} onChange={setArm}
                 options={[{ value:"", label:"Select arm…" }, ...arms.map(a => ({ value:a, label:a || "—" }))]}/>
          </div>

          <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:8 }}>
            <Btn variant="ghost" size="sm" onClick={() => downloadCsv("student-import-template.csv", STUDENT_TEMPLATE)}>⬇ Download template</Btn>
          </div>
          <label style={{ display:"block", border:`2px dashed ${C.border}`, borderRadius:12, padding:"22px", textAlign:"center", background:"#F8FAFC", cursor:"pointer" }}>
            <div style={{ fontSize:26, marginBottom:6 }}>📄</div>
            <div style={{ fontSize:13, fontWeight:600, color:C.textMid }}>{fileName || "Click to choose a CSV or Excel file"}</div>
            <div style={{ fontSize:11, color:C.textMuted, marginTop:4 }}>Expected columns: Student Name, Admission No, Date of Birth, Gender, Father Name, Mobile Number</div>
            <input type="file" accept=".csv,.txt,.xlsx,.xls" onChange={onFile} style={{ display:"none" }}/>
          </label>

          {rows.length > 0 && (
            <div style={{ marginTop:14 }}>
              <div style={{ fontSize:12, fontWeight:700, color:C.textMid, marginBottom:6 }}>{rows.length} student{rows.length === 1 ? "" : "s"} ready to import {rows.length > 50 ? "(showing first 50)" : ""}</div>
              <div style={{ maxHeight:230, overflowY:"auto", border:`1px solid ${C.border}`, borderRadius:8 }}>
                <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
                  <thead><tr style={{ background:"#F8FAFC", position:"sticky", top:0 }}>{["#","Name","Admission No","Gender","D.O.B","Guardian"].map(h => <th key={h} style={{ padding:"7px 10px", textAlign:"left", fontSize:10, color:C.textMuted, textTransform:"uppercase" }}>{h}</th>)}</tr></thead>
                  <tbody>
                    {rows.slice(0, 50).map((r, i) => (
                      <tr key={i} style={{ borderTop:`1px solid ${C.border}` }}>
                        <td style={{ padding:"6px 10px", color:C.textMuted }}>{i + 1}</td>
                        <td style={{ padding:"6px 10px", fontWeight:600 }}>{r.name || <span style={{ color:C.coral }}>Missing name</span>}</td>
                        <td style={{ padding:"6px 10px", color:C.textMid }}>{r.admission_number || "—"}</td>
                        <td style={{ padding:"6px 10px", color:C.textMid }}>{r.gender || "—"}</td>
                        <td style={{ padding:"6px 10px", color:C.textMid }}>{r.date_of_birth || "—"}</td>
                        <td style={{ padding:"6px 10px", color:C.textMid }}>{r.guardian_name || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {error && <div style={{ marginTop:14, padding:"9px 12px", borderRadius:8, background:C.coralLight, color:C.coral, fontSize:12, fontWeight:600 }}>{error}</div>}
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:18 }}>
            <Btn variant="secondary" onClick={onClose} disabled={busy}>Cancel</Btn>
            <Btn variant="primary" onClick={doImport} disabled={busy || !classId || !rows.length}>
              {busy ? "Importing…" : `Import ${rows.length || ""} Student${rows.length === 1 ? "" : "s"}`}
            </Btn>
          </div>
        </div>
      )}
    </Modal>
  );
};

// ── Import Staff (CSV / Excel) ──────────────────────────────────────────────────
const ImportStaffModal = ({ onClose, onImported }) => {
  const [rows, setRows]         = useState([]);
  const [fileName, setFileName] = useState("");
  const [error, setError]       = useState(null);
  const [busy, setBusy]         = useState(false);
  const [result, setResult]     = useState(null);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null); setResult(null); setFileName(file.name);
    try {
      const aoa = await readSheet(file);
      const mapped = mapRowsWith(aoa, STAFF_ALIASES);
      if (!mapped.length) {
        const hdrs = (aoa[0] || []).map(h => String(h ?? "").trim()).filter(Boolean).join(", ");
        setError(`No staff rows found. Detected headers: ${hdrs || "none"}. The first row must include a "Staff Name" (or "First Name"/"Last Name") column.`);
        setRows([]); return;
      }
      setRows(mapped);
    } catch (err) {
      setRows([]);
      setError(err?.message || "Could not read that file. Please upload a .csv, .xlsx or .xls file.");
    }
  };

  const doImport = async () => {
    if (!rows.length) { setError("Please choose a file with at least one staff member."); return; }
    setBusy(true); setError(null);
    try {
      const res = await importStaff(rows);
      setResult(res?.data ?? { created: 0, failed: 0, errors: [] });
    } catch (err) {
      setError(err?.message || err?.data?.error || "Import failed.");
    } finally { setBusy(false); }
  };

  return (
    <Modal title="📥 Import Staff" onClose={busy ? () => {} : onClose} width={720}>
      {result ? (
        <div>
          <div style={{ padding:"16px", borderRadius:10, background:C.accentLight, border:`1px solid ${C.accent}33`, marginBottom:14 }}>
            <div style={{ fontSize:15, fontWeight:800, color:C.accentDark }}>✅ {result.created} staff member{result.created === 1 ? "" : "s"} imported</div>
            {result.failed > 0 && <div style={{ fontSize:12, color:C.coral, fontWeight:600, marginTop:4 }}>{result.failed} row{result.failed === 1 ? "" : "s"} skipped</div>}
          </div>
          {result.errors?.length > 0 && (
            <div style={{ maxHeight:200, overflowY:"auto", border:`1px solid ${C.border}`, borderRadius:8, marginBottom:14 }}>
              <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
                <thead><tr style={{ background:"#F8FAFC" }}>{["Row","Name","Reason"].map(h => <th key={h} style={{ padding:"7px 10px", textAlign:"left", fontSize:10, color:C.textMuted, textTransform:"uppercase" }}>{h}</th>)}</tr></thead>
                <tbody>
                  {result.errors.map((er, i) => (
                    <tr key={i} style={{ borderTop:`1px solid ${C.border}` }}>
                      <td style={{ padding:"6px 10px", color:C.textMuted }}>{er.row}</td>
                      <td style={{ padding:"6px 10px" }}>{er.name || "—"}</td>
                      <td style={{ padding:"6px 10px", color:C.coral }}>{er.error}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div style={{ display:"flex", justifyContent:"flex-end" }}>
            <Btn variant="primary" onClick={onImported}>Done</Btn>
          </div>
        </div>
      ) : (
        <div>
          <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:8 }}>
            <Btn variant="ghost" size="sm" onClick={() => downloadCsv("staff-import-template.csv", STAFF_TEMPLATE)}>⬇ Download template</Btn>
          </div>
          <label style={{ display:"block", border:`2px dashed ${C.border}`, borderRadius:12, padding:"22px", textAlign:"center", background:"#F8FAFC", cursor:"pointer" }}>
            <div style={{ fontSize:26, marginBottom:6 }}>📄</div>
            <div style={{ fontSize:13, fontWeight:600, color:C.textMid }}>{fileName || "Click to choose a CSV or Excel file"}</div>
            <div style={{ fontSize:11, color:C.textMuted, marginTop:4 }}>Columns: Staff ID, Name, Email, Role, Designation, Department, Phone</div>
            <input type="file" accept=".csv,.txt,.xlsx,.xls" onChange={onFile} style={{ display:"none" }}/>
          </label>
          <div style={{ fontSize:11, color:C.textMuted, marginTop:8 }}>Role accepts: Teacher, Accountant/Bursar, Admin/Principal. Default password is <strong>password123</strong>. Assign classes/subjects afterwards from each staff member.</div>

          {error && <div style={{ marginTop:12, padding:"9px 12px", borderRadius:8, background:C.coralLight, color:"#991B1B", fontSize:12, fontWeight:500 }}>{error}</div>}

          {rows.length > 0 && (
            <div style={{ marginTop:14 }}>
              <div style={{ fontSize:12, fontWeight:700, color:C.textMid, marginBottom:6 }}>{rows.length} staff member{rows.length === 1 ? "" : "s"} ready to import {rows.length > 50 ? "(showing first 50)" : ""}</div>
              <div style={{ maxHeight:230, overflowY:"auto", border:`1px solid ${C.border}`, borderRadius:8 }}>
                <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
                  <thead><tr style={{ background:"#F8FAFC", position:"sticky", top:0 }}>{["#","Name","Email","Role","Department","Designation"].map(h => <th key={h} style={{ padding:"7px 10px", textAlign:"left", fontSize:10, color:C.textMuted, textTransform:"uppercase" }}>{h}</th>)}</tr></thead>
                  <tbody>
                    {rows.slice(0, 50).map((r, i) => (
                      <tr key={i} style={{ borderTop:`1px solid ${C.border}` }}>
                        <td style={{ padding:"6px 10px", color:C.textMuted }}>{i + 1}</td>
                        <td style={{ padding:"6px 10px", fontWeight:600 }}>{r.name || <span style={{ color:C.coral }}>Missing name</span>}</td>
                        <td style={{ padding:"6px 10px", color:C.textMid }}>{r.email || "—"}</td>
                        <td style={{ padding:"6px 10px", color:C.textMid }}>{r.role || "Teacher"}</td>
                        <td style={{ padding:"6px 10px", color:C.textMid }}>{r.department || "—"}</td>
                        <td style={{ padding:"6px 10px", color:C.textMid }}>{r.designation || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div style={{ display:"flex", justifyContent:"flex-end", gap:9, marginTop:16 }}>
            <Btn variant="secondary" onClick={onClose} disabled={busy}>Cancel</Btn>
            <Btn variant="primary" onClick={doImport} disabled={busy || !rows.length}>
              {busy ? "Importing…" : `Import ${rows.length || ""} Staff`}
            </Btn>
          </div>
        </div>
      )}
    </Modal>
  );
};

// ── Students ──────────────────────────────────────────────────────────────────
const Students = () => {
  const [searchInput,setSearchInput]=useState("");
  const [search,setSearch]=useState("");
  const [classForm,setClassForm]=useState("");
  const [arm,setArm]=useState("");
  const [page,setPage]=useState(1);
  const [perPage,setPerPage]=useState(25);
  const [sort,setSort]=useState("name");   // name | id | class | email
  const [dir,setDir]=useState("asc");
  const [selected,setSelected]=useState(null);
  const [detail,setDetail]=useState(null);   // full record for the open student (attendance + performance)
  const [students,setStudents]=useState([]);
  const [meta,setMeta]=useState({total:0,page:1,per_page:25,pages:1});
  const [classes,setClasses]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState(null);
  const [reloadKey,setReloadKey]=useState(0);
  const [showAdd,setShowAdd]=useState(false);
  const [editStu,setEditStu]=useState(null);    // student being edited
  const [showImport,setShowImport]=useState(false);
  const [isAdminUser,setIsAdminUser]=useState(true);   // gates add/import/delete (teachers can only edit)
  useEffect(()=>{ getMyAssignments().then(r=>{ const d=r?.data??r; setIsAdminUser(!!d?.is_admin); }).catch(()=>{}); },[]);
  const [sel,setSel]=useState(()=>new Set());   // selected student ids (for bulk delete)
  const [del,setDel]=useState(null);            // pending delete confirmation { ids:[], label }
  const [deleting,setDeleting]=useState(false);
  const [toast,setToast]=useState("");
  const flash=msg=>{ setToast(msg); setTimeout(()=>setToast(""),2600); };
  const [exportOpen,setExportOpen]=useState(false);   // export menu open?
  const [exporting,setExporting]=useState(false);     // export in progress

  // Class / arm options for the filter dropdowns.
  useEffect(()=>{
    let cancelled=false;
    getClasses().then(res=>{
      if(cancelled) return;
      const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setClasses(list);
    }).catch(()=>{ if(!cancelled) setClasses([]); });
    return ()=>{ cancelled=true; };
  },[]);

  // Debounce the search box so we don't fire a request per keystroke.
  useEffect(()=>{
    const t=setTimeout(()=>{ setSearch(searchInput); setPage(1); },350);
    return ()=>clearTimeout(t);
  },[searchInput]);

  const parsedClasses = classes.map(c=>({ ...c, ...splitClassName(c.name) }));
  const forms   = [...new Set(parsedClasses.map(c=>c.form))];
  const armOpts = parsedClasses.filter(c=>c.form===classForm).map(c=>c.arm);
  const classId = parsedClasses.find(c=>c.form===classForm && c.arm===arm)?.id ?? null;
  const hasFilters = !!(searchInput || classForm || arm);

  // Server-side fetch: search + class/arm filter + pagination.
  useEffect(()=>{
    let cancelled=false;
    setLoading(true); setError(null);
    const params={ page, per_page:perPage, sort, dir };
    if(search) params.search=search;
    if(classId) params.class_id=classId;
    else if(classForm) params.form=classForm;
    getStudents(params)
      .then(res=>{
        if(cancelled) return;
        const data = res?.data ?? res ?? {};
        const list = Array.isArray(data?.students) ? data.students
                   : Array.isArray(data) ? data
                   : Array.isArray(data?.data) ? data.data
                   : [];
        setStudents(list.map(normStudent));
        setMeta(data?.meta ?? { total:list.length, page, per_page:perPage, pages:1 });
        setSel(new Set());   // reset selection whenever the page/filter/data changes
      })
      .catch(err=>{ if(!cancelled) setError(err?.message || "Failed to load students."); })
      .finally(()=>{ if(!cancelled) setLoading(false); });
    return ()=>{ cancelled=true; };
  },[search,classId,classForm,page,perPage,sort,dir,reloadKey]);

  // When a student is opened, load their full record (real attendance + per-subject
  // performance). detail===null means "still loading"; {} means loaded-but-empty.
  useEffect(()=>{
    if(!selected){ setDetail(null); return; }
    let cancelled=false; setDetail(null);
    getStudent(selected.id)
      .then(res=>{ if(!cancelled) setDetail(res?.data ?? res ?? {}); })
      .catch(()=>{ if(!cancelled) setDetail({}); });
    return ()=>{ cancelled=true; };
  },[selected]);

  // Click a column header to sort (toggles direction on the active column).
  const toggleSort = col => { if(sort===col){ setDir(d=>d==="asc"?"desc":"asc"); } else { setSort(col); setDir("asc"); } setPage(1); };
  const sortArrow = col => sort===col ? (dir==="asc" ? " ▲" : " ▼") : "";

  const clearFilters=()=>{ setSearchInput(""); setSearch(""); setClassForm(""); setArm(""); setPage(1); };
  const total = meta?.total ?? 0;
  const pages = Math.max(1, meta?.pages ?? 1);
  const start = total===0 ? 0 : (page-1)*perPage+1;
  const end   = Math.min(page*perPage, total);

  // Selection + delete
  const toggle    = id => setSel(p => { const n=new Set(p); n.has(id)?n.delete(id):n.add(id); return n; });
  const allOnPage = students.length>0 && students.every(s=>sel.has(s.id));
  const toggleAll = () => setSel(p => { const n=new Set(p); const on=students.every(s=>p.has(s.id)); students.forEach(s=>on?n.delete(s.id):n.add(s.id)); return n; });
  const askDeleteOne      = s => setDel({ ids:[s.id], label:s.name });
  const askDeleteSelected = () => { if(sel.size) setDel({ ids:[...sel], label:`${sel.size} selected student${sel.size===1?"":"s"}` }); };
  const confirmDelete = async () => {
    if(!del) return;
    setDeleting(true);
    try {
      if(del.ids.length===1) await deleteStudent(del.ids[0]);
      else                   await bulkDeleteStudents(del.ids);
      flash(`Deleted ${del.ids.length} student${del.ids.length===1?"":"s"}.`);
      setDel(null); setSel(new Set()); setReloadKey(k=>k+1);
    } catch(err){ flash(err?.message || "Delete failed."); }
    finally { setDeleting(false); }
  };

  // ── Export ──────────────────────────────────────────────────────────────────
  const titleCase = g => g ? String(g).replace(/^./,ch=>ch.toUpperCase()) : "—";
  // Pull EVERY student matching the current search / class filters (all pages),
  // in the current sort order — not just the visible page.
  const fetchAllStudents = async () => {
    const out = []; let pageN = 1, pages = 1, guard = 0;
    do {
      const params = { page: pageN, per_page: 200, sort, dir };
      if (search) params.search = search;
      if (classId) params.class_id = classId;
      else if (classForm) params.form = classForm;
      const res = await getStudents(params);
      const data = res?.data ?? res ?? {};
      const list = Array.isArray(data?.students) ? data.students
                 : Array.isArray(data) ? data
                 : Array.isArray(data?.data) ? data.data : [];
      out.push(...list.map(normStudent));
      pages = data?.meta?.pages ?? 1;
      if (!list.length) break;
    } while (++pageN <= pages && ++guard < 100);
    return out;
  };
  const doExport = async fmt => {
    setExportOpen(false);
    if (exporting) return;
    setExporting(true);
    try {
      const all = await fetchAllStudents();
      if (!all.length) { flash("No students to export."); return; }
      const cols = ["#","Name","Student ID","Class","Gender","Guardian","Phone"];
      const rows = all.map((s,i)=>[ i+1, s.name||"—", s.student_id||s.id||"—", s.class||"—", titleCase(s.gender), s.guardian_name||"—", s.guardian_phone||s.phone||"—" ]);
      const stamp = new Date().toISOString().slice(0,10);
      const fileBase = `Students_${stamp}`;
      if (fmt==="excel") {
        const mod = await import("xlsx");
        const XLSX = mod?.utils ? mod : (mod?.default || mod);
        if(!XLSX?.utils) throw new Error("Spreadsheet export failed to load. Please retry.");
        const ws = XLSX.utils.aoa_to_sheet([cols, ...rows]);
        ws["!cols"] = [{wch:5},{wch:26},{wch:14},{wch:16},{wch:9},{wch:24},{wch:16}];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Students");
        XLSX.writeFile(wb, fileBase + ".xlsx");
      } else {
        const th = cols.map(c=>`<th style="text-align:left;border:1px solid #bbb;padding:6px 9px;background:#f3f4f6;font-size:12px">${escHtml(c)}</th>`).join("");
        const trs = rows.map(r=>`<tr>${r.map(c=>`<td style="border:1px solid #ddd;padding:5px 9px;font-size:12px">${escHtml(c)}</td>`).join("")}</tr>`).join("");
        const body = `<h1>Students</h1><p class="mk">${all.length} student${all.length===1?"":"s"} · exported ${stamp}</p>`
                   + `<table style="border-collapse:collapse;width:100%"><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table>`;
        if (fmt==="word") downloadDoc(fileBase, "Students", body);
        else if (!printDocPdf("Students", body)) flash("Allow pop-ups for this site to export as PDF.");
      }
    } catch(err){ flash(err?.message || "Export failed."); }
    finally { setExporting(false); }
  };

  if(selected){
    const d = detail || {};
    const loadingDetail = detail===null;
    const att = d.attendance_summary || {};
    const attTotal = Number(att.total||0);
    const perf = Array.isArray(d.performance) ? d.performance : [];
    const inv = d.invoice;
    const feeStatus = inv ? (inv.status==="paid"?"Paid":inv.status==="partial"?"Part-paid":"Unpaid")
                          : (selected.fees && selected.fees!=="—" ? selected.fees : null);
    const guardian = selected.guardian_name || d.guardian_name || "—";
    const phone    = selected.guardian_phone || selected.phone || d.guardian_phone || "—";
    const admNo    = d.admission_number || selected.admission_number || "—";
    const gender   = (selected.gender || d.gender) ? (selected.gender||d.gender).replace(/^./,ch=>ch.toUpperCase()) : "—";
    const avgPct   = perf.length ? Math.round(perf.reduce((a,p)=>a+Number(p.pct||0),0)/perf.length) : null;
    const perfC    = [C.sky,C.accent,C.amber,C.purple,C.coral,C.teal||C.sky];
    return (
    <div className="fi">
      <Btn onClick={()=>setSelected(null)} variant="secondary" size="sm" style={{marginBottom:16}}>← Back</Btn>
      <div style={{display:"grid",gridTemplateColumns:"270px 1fr",gap:16}}>
        <Card>
          <div style={{textAlign:"center",padding:"6px 0 14px"}}>
            <Avatar initials={selected.avatar} size={66} color={C.accent}/>
            <div style={{marginTop:10,fontSize:15,fontWeight:700}}>{selected.name}</div>
            <div style={{fontSize:11,color:C.textMuted,marginTop:3}}>{selected.class}</div>
            {feeStatus && <Badge color={feeStatus==="Paid"?"green":feeStatus==="Part-paid"?"amber":"red"}>{feeStatus}</Badge>}
          </div>
          <div style={{borderTop:`1px solid ${C.border}`,paddingTop:12,display:"flex",flexDirection:"column",gap:9}}>
            {[["Student ID",selected.student_id||selected.id],["Admission No",admNo],["Gender",gender],["Term Average",avgPct!=null?avgPct+"%":"—"],["Guardian",guardian],["Phone",phone]].map(([k,v])=>(
              <div key={k} style={{display:"flex",justifyContent:"space-between",fontSize:12,gap:10}}><span style={{color:C.textMuted}}>{k}</span><span style={{fontWeight:600,textAlign:"right"}}>{v}</span></div>
            ))}
          </div>
        </Card>
        <div style={{display:"flex",flexDirection:"column",gap:14}}>
          <Card>
            <div style={{fontSize:13,fontWeight:700,marginBottom:12}}>Academic Performance</div>
            {loadingDetail ? (
              <div style={{fontSize:12,color:C.textMuted,padding:"10px 0"}}>Loading…</div>
            ) : perf.length===0 ? (
              <div style={{fontSize:12,color:C.textMuted,padding:"16px 0",textAlign:"center"}}>No results recorded for this term yet.</div>
            ) : (
              <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:9}}>
                {perf.map((p,i)=>{ const v=Number(p.pct||0); const c=perfC[i%perfC.length]; return (
                  <div key={p.subject} style={{padding:"10px 11px",borderRadius:9,border:`1px solid ${C.border}`}}>
                    <div style={{fontSize:10,color:C.textMuted,marginBottom:4}}>{p.subject}</div>
                    <div style={{fontSize:19,fontWeight:700,color:v>=80?C.accentDark:v>=60?C.amber:C.coral}}>{v}%</div>
                    <div style={{marginTop:4,height:4,borderRadius:99,background:C.border}}><div style={{height:4,borderRadius:99,background:c,width:v+"%"}}/></div>
                  </div>
                );})}
              </div>
            )}
          </Card>
          <Card>
            <div style={{fontSize:13,fontWeight:700,marginBottom:10}}>Attendance</div>
            {loadingDetail ? (
              <div style={{fontSize:12,color:C.textMuted,padding:"10px 0"}}>Loading…</div>
            ) : attTotal===0 ? (
              <div style={{fontSize:12,color:C.textMuted,padding:"16px 0",textAlign:"center"}}>No attendance recorded yet.</div>
            ) : (
              <div style={{display:"flex",gap:14}}>
                {[["Present",Number(att.present||0),"green"],["Absent",Number(att.absent||0),"red"],["Late",Number(att.late||0),"amber"]].map(([l,v,c])=>(
                  <div key={l} style={{flex:1,padding:"11px",borderRadius:9,background:C[c+"Light"]||"#F3F4F6",textAlign:"center"}}>
                    <div style={{fontSize:19,fontWeight:700}}>{v}</div>
                    <div style={{fontSize:10,color:C.textMuted,marginTop:2}}>{l}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
    );
  }
  return (
    <div className="fi">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12,gap:10,flexWrap:"wrap"}}>
        <Input value={searchInput} onChange={setSearchInput} placeholder="🔍 Search name or ID…" style={{flex:"1 1 220px",minWidth:160,maxWidth:320}}/>
        <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",justifyContent:"flex-end"}}>
          <div style={{position:"relative"}}>
            <Btn variant="secondary" onClick={()=>setExportOpen(o=>!o)} disabled={exporting}>{exporting?"Exporting…":"⬇ Export ▾"}</Btn>
            {exportOpen && (<>
              <div onClick={()=>setExportOpen(false)} style={{position:"fixed",inset:0,zIndex:40}}/>
              <div style={{position:"absolute",right:0,top:"calc(100% + 6px)",zIndex:41,background:"#fff",border:`1px solid ${C.border}`,borderRadius:10,boxShadow:"0 10px 30px rgba(0,0,0,.12)",overflow:"hidden",minWidth:180}}>
                {[["pdf","📄  PDF"],["word","📝  Word (.doc)"],["excel","📊  Excel (.xlsx)"]].map(([f,label])=>(
                  <div key={f} onClick={()=>doExport(f)} style={{padding:"9px 14px",fontSize:12,fontWeight:500,color:C.textMid,cursor:"pointer",whiteSpace:"nowrap"}}
                       onMouseEnter={e=>e.currentTarget.style.background="#F8FAFC"} onMouseLeave={e=>e.currentTarget.style.background="#fff"}>{label}</div>
                ))}
              </div>
            </>)}
          </div>
          {isAdminUser && <><Btn variant="secondary" onClick={()=>setShowImport(true)}>📥 Import Students</Btn><Btn variant="primary" onClick={()=>setShowAdd(true)}>+ Add Student</Btn></>}
        </div>
      </div>
      <div style={{display:"flex",gap:10,alignItems:"flex-end",flexWrap:"wrap",marginBottom:16}}>
        <Sel label="Class" value={classForm} onChange={v=>{ setClassForm(v); setArm(""); setPage(1); }}
             options={[{value:"",label:"All classes"},...forms.map(f=>({value:f,label:f}))]} style={{width:160}}/>
        <Sel label="Arm" value={arm} onChange={v=>{ setArm(v); setPage(1); }}
             options={[{value:"",label:classForm?"All arms":"—"},...armOpts.map(a=>({value:a,label:a||"—"}))]} style={{width:130}}/>
        <Sel label="Per page" value={String(perPage)} onChange={v=>{ setPerPage(Number(v)); setPage(1); }}
             options={[10,25,50,100].map(n=>({value:String(n),label:String(n)}))} style={{width:110}}/>
        {hasFilters && <Btn variant="ghost" size="sm" onClick={clearFilters}>✕ Clear</Btn>}
        <div style={{marginLeft:"auto",fontSize:12,color:C.textMuted,fontWeight:600}}>{total} student{total===1?"":"s"}</div>
      </div>
      {showAdd && (
        <AddStudentModal
          onClose={()=>setShowAdd(false)}
          onCreated={(info)=>{ setShowAdd(false); flash(info?.email ? `Student created · login email: ${info.email}` : "Student created."); setReloadKey(k=>k+1); }}
        />
      )}
      {editStu && (
        <AddStudentModal edit={editStu}
          onClose={()=>setEditStu(null)}
          onCreated={()=>{ setEditStu(null); flash("Student updated."); setReloadKey(k=>k+1); }}
        />
      )}
      {showImport && (
        <ImportStudentsModal
          onClose={()=>setShowImport(false)}
          onImported={()=>{ setShowImport(false); setReloadKey(k=>k+1); }}
        />
      )}
      {sel.size>0 && (
        <div style={{display:"flex",alignItems:"center",gap:12,padding:"10px 14px",marginBottom:12,borderRadius:10,background:C.coralLight||"#FEE2E2",border:`1px solid ${C.coral}`}}>
          <span style={{fontSize:12,fontWeight:700,color:C.coral}}>{sel.size} selected</span>
          <Btn size="sm" variant="danger" onClick={askDeleteSelected}>🗑 Delete selected</Btn>
          <Btn size="sm" variant="ghost" onClick={()=>setSel(new Set())}>Clear selection</Btn>
        </div>
      )}
      {del && (
        <Modal title={del.ids.length===1?"Delete student?":"Delete students?"} onClose={deleting?()=>{}:()=>setDel(null)} width={440}>
          <div style={{fontSize:13,color:C.textMid,lineHeight:1.6}}>
            You're about to delete <strong>{del.label}</strong>. They will be removed from active student lists, classes and rosters. This cannot be undone from here.
          </div>
          <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:20}}>
            <Btn variant="secondary" onClick={()=>setDel(null)} disabled={deleting}>Cancel</Btn>
            <Btn variant="danger" onClick={confirmDelete} disabled={deleting}>{deleting?"Deleting…":`Delete ${del.ids.length} student${del.ids.length===1?"":"s"}`}</Btn>
          </div>
        </Modal>
      )}
      {toast && <div style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600,boxShadow:"0 8px 28px rgba(0,0,0,.2)",borderLeft:`4px solid ${C.accent}`}}>{toast}</div>}
      {loading ? (
        <Card>
          <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"60px 20px",gap:14}}>
            <div style={{width:36,height:36,borderRadius:"50%",border:`3px solid ${C.border}`,borderTopColor:C.accent,animation:"spin .8s linear infinite"}}/>
            <span style={{fontSize:12,color:C.textMuted,fontWeight:500}}>Loading students…</span>
          </div>
        </Card>
      ) : error ? (
        <Card>
          <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"40px 20px",gap:10}}>
            <div style={{fontSize:13,fontWeight:600,color:C.coral}}>Couldn't load students</div>
            <div style={{fontSize:11,color:C.textMuted}}>{error}</div>
            <Btn variant="secondary" size="sm" onClick={()=>setReloadKey(k=>k+1)} style={{marginTop:6}}>Retry</Btn>
          </div>
        </Card>
      ) : (
      <Card style={{padding:0}}>
        <div style={{overflowX:"auto"}}>
        <table style={{width:"100%",borderCollapse:"collapse",minWidth:640}}>
          <thead><tr style={{borderBottom:`1px solid ${C.border}`,background:"#F8FAFC"}}>
            <th style={{padding:"10px 15px",width:34}}>{isAdminUser && <input type="checkbox" checked={allOnPage} onChange={toggleAll} title="Select all on this page" style={{width:15,height:15,cursor:"pointer"}}/>}</th>
            {[["Student","name"],["ID","id"],["Class","class"],["Gender","gender"],["GPA",null],["Fees",null],["Action",null]].map(([h,col])=>(
              <th key={h} onClick={col?()=>toggleSort(col):undefined}
                  style={{padding:"10px 15px",textAlign:"left",fontSize:10,fontWeight:700,color:col&&sort===col?C.accentDark:C.textMuted,textTransform:"uppercase",letterSpacing:".5px",cursor:col?"pointer":"default",userSelect:"none",whiteSpace:"nowrap"}}
                  title={col?"Click to sort":undefined}>{h}{col?<span style={{color:C.accent}}>{sortArrow(col)}</span>:null}</th>
            ))}
          </tr></thead>
          <tbody>
            {students.length===0 ? (
              <tr><td colSpan={8} style={{padding:"36px 15px",textAlign:"center",fontSize:12,color:C.textMuted}}>{hasFilters?"No students match these filters.":"No students yet."}</td></tr>
            ) : students.map((s,i)=>(
              <tr key={s.id} style={{borderBottom:`1px solid ${C.border}`,transition:"background .1s",background:sel.has(s.id)?C.accentLight:"transparent"}} onMouseEnter={e=>{if(!sel.has(s.id))e.currentTarget.style.background="#F8FAFC"}} onMouseLeave={e=>{e.currentTarget.style.background=sel.has(s.id)?C.accentLight:"transparent"}}>
                <td style={{padding:"10px 15px"}}>{isAdminUser && <input type="checkbox" checked={sel.has(s.id)} onChange={()=>toggle(s.id)} style={{width:15,height:15,cursor:"pointer"}}/>}</td>
                <td style={{padding:"10px 15px"}}><div style={{display:"flex",alignItems:"center",gap:9}}><Avatar initials={s.avatar} size={28} color={[C.accent,C.sky,C.purple,C.amber,C.coral][i%5]}/><span style={{fontSize:12,fontWeight:600}}>{s.name}</span></div></td>
                <td style={{padding:"10px 15px",fontSize:11,color:C.textMuted,fontFamily:"monospace"}}>{s.student_id||s.id}</td>
                <td style={{padding:"10px 15px",fontSize:12}}>{s.class}</td>
                <td style={{padding:"10px 15px",fontSize:12,color:C.textMid}}>{s.gender ? s.gender.replace(/^./,ch=>ch.toUpperCase()) : "—"}</td>
                <td style={{padding:"10px 15px",fontSize:13,fontWeight:700,color:s.gpa>=3.5?C.accentDark:s.gpa>=2.5?C.amber:C.coral}}>{s.gpa}</td>
                <td style={{padding:"10px 15px"}}><Badge color={s.fees==="Paid"?"green":"red"} size="sm">{s.fees}</Badge></td>
                <td style={{padding:"10px 15px"}}><div style={{display:"flex",gap:6}}><Btn onClick={()=>setSelected(s)} size="sm" variant="secondary">View</Btn><Btn onClick={()=>setEditStu(s)} size="sm" variant="secondary">Edit</Btn>{isAdminUser && <Btn onClick={()=>askDeleteOne(s)} size="sm" variant="danger">Delete</Btn>}</div></td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {/* Pagination */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"12px 15px",borderTop:`1px solid ${C.border}`,flexWrap:"wrap",gap:10}}>
          <span style={{fontSize:12,color:C.textMuted}}>Showing {start}–{end} of {total}</span>
          <div style={{display:"flex",alignItems:"center",gap:6}}>
            <Btn size="sm" variant="secondary" onClick={()=>setPage(1)} disabled={page<=1}>« First</Btn>
            <Btn size="sm" variant="secondary" onClick={()=>setPage(p=>Math.max(1,p-1))} disabled={page<=1}>‹ Prev</Btn>
            <span style={{fontSize:12,fontWeight:600,padding:"0 8px"}}>Page {page} of {pages}</span>
            <Btn size="sm" variant="secondary" onClick={()=>setPage(p=>Math.min(pages,p+1))} disabled={page>=pages}>Next ›</Btn>
            <Btn size="sm" variant="secondary" onClick={()=>setPage(pages)} disabled={page>=pages}>Last »</Btn>
          </div>
        </div>
      </Card>
      )}
    </div>
  );
};



// ═══════════════════════════════════════════════════════════════════════════════
// ATTENDANCE  — QR/Biometric, Excused/Unexcused, Early Dismissal, Comments
// ═══════════════════════════════════════════════════════════════════════════════
const STATUS_OPTS = [
  { value:"present",           label:"✅ Present" },
  { value:"absent-excused",    label:"🔵 Absent – Excused" },
  { value:"absent-unexcused",  label:"🔴 Absent – Unexcused" },
  { value:"late",              label:"⏰ Late" },
  { value:"late-excused",      label:"🔵 Late – Excused" },
  { value:"early-dismissal",   label:"🚪 Early Dismissal" },
];

const QRScanner = ({ onClose, onScan }) => {
  const [scanned, setScanned] = useState([]);
  const [scanning, setScanning] = useState(true);

  useState(() => {
    let i = 0;
    const t = setInterval(() => {
      if (i < STUDENTS.length) {
        setScanned(p => [...p, { id: STUDENTS[i].id, name: STUDENTS[i].name, time: new Date().toLocaleTimeString() }]);
        i++;
      } else {
        setScanning(false);
        clearInterval(t);
      }
    }, 800);
    return () => clearInterval(t);
  }, []);

  return (
    <div>
      <div style={{ display:"flex", gap:16, marginBottom:18 }}>
        {/* Viewfinder */}
        <div style={{ width:196, height:196, borderRadius:12, background:"#0D1B2A", position:"relative", overflow:"hidden", flexShrink:0 }}>
          {[{top:8,left:8},{top:8,right:8},{bottom:8,left:8},{bottom:8,right:8}].map((pos,i) => (
            <div key={i} style={{ position:"absolute", width:22, height:22, border:"3px solid "+C.accent,
              borderBottomWidth: "top" in pos ? 0 : "3px",
              borderTopWidth:    "bottom" in pos ? 0 : "3px",
              borderRightWidth:  "left" in pos ? 0 : "3px",
              borderLeftWidth:   "right" in pos ? 0 : "3px",
              ...pos
            }}/>
          ))}
          {scanning && (
            <div style={{ position:"absolute", left:8, right:8, height:2, background:C.accent, boxShadow:"0 0 8px "+C.accent, animation:"qrScan 1.5s linear infinite" }}/>
          )}
          <div style={{ position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center", color:scanning?C.accent:"#2ECC9A", fontSize:11, fontWeight:600 }}>
            {scanning ? "SCANNING…" : "DONE ✓"}
          </div>
        </div>
        {/* Results */}
        <div style={{ flex:1 }}>
          <div style={{ fontSize:11, fontWeight:700, color:C.textMid, marginBottom:8, textTransform:"uppercase", letterSpacing:".4px" }}>Scan Results</div>
          <div style={{ maxHeight:160, overflowY:"auto", display:"flex", flexDirection:"column", gap:5 }}>
            {scanned.map((s,i) => (
              <div key={i} style={{ display:"flex", justifyContent:"space-between", padding:"6px 10px", borderRadius:7, background:C.accentLight, fontSize:12, animation:"fadeIn .3s ease" }}>
                <span style={{ fontWeight:600, color:C.accentDark }}>{s.name}</span>
                <span style={{ color:C.textMuted }}>{s.time}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div style={{ display:"flex", gap:9, justifyContent:"flex-end" }}>
        <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
        <Btn variant="primary" onClick={() => onScan(scanned)} disabled={scanned.length === 0}>
          ✅ Apply ({scanned.length}) Scans
        </Btn>
      </div>
    </div>
  );
};

const BiometricModal = ({ onClose, onDone }) => {
  const [step, setStep] = useState("ready");
  useState(() => {
    if (step === "scanning") {
      const t = setTimeout(() => setStep("done"), 2000);
      return () => clearTimeout(t);
    }
  }, [step]);
  return (
    <div style={{ textAlign:"center", padding:"10px 0" }}>
      <div style={{ width:80, height:80, borderRadius:"50%", background:step==="done"?C.accentLight:"#F1F5F9", border:`3px solid ${step==="done"?C.accent:step==="scanning"?C.sky:C.border}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:36, margin:"0 auto 16px", transition:"all .3s" }}>
        {step === "done" ? "✅" : "👆"}
      </div>
      <div style={{ fontSize:14, fontWeight:700, marginBottom:6 }}>
        {step==="ready" ? "Place Finger on Scanner" : step==="scanning" ? "Reading…" : "Fingerprint Matched!"}
      </div>
      <div style={{ fontSize:12, color:C.textMid, marginBottom:20 }}>
        {step==="done" ? "Kofi Mensah — ST002 marked Present" : "Hold still while the sensor reads your fingerprint"}
      </div>
      <div style={{ display:"flex", gap:9, justifyContent:"center" }}>
        {step==="ready"    && <Btn variant="primary" onClick={() => setStep("scanning")}>Start Scan</Btn>}
        {step==="scanning" && <Btn variant="ghost" disabled>Scanning…</Btn>}
        {step==="done"     && <><Btn variant="secondary" onClick={() => setStep("ready")}>Scan Next</Btn><Btn variant="primary" onClick={onDone}>Done</Btn></>}
        <Btn variant="ghost" onClick={onClose}>Close</Btn>
      </div>
    </div>
  );
};

const Attendance = () => {
  const [method,  setMethod]  = useState("manual");
  const [modal,   setModal]   = useState(null);
  const [classes, setClasses] = useState([]);
  const [terms,   setTerms]   = useState([]);
  const [classId, setClassId] = useState("");
  const [termId,  setTermId]  = useState("");
  const [date,    setDate]    = useState(() => new Date().toISOString().slice(0,10));
  const [students,setStudents]= useState([]);
  const [records, setRecords] = useState({});   // studentId -> { status, comment, dismissTime }
  const [loading, setLoading] = useState(false);
  const [saving,  setSaving]  = useState(false);
  const [toast,   setToast]   = useState("");
  const flash = m => { setToast(m); setTimeout(() => setToast(""), 2600); };

  useEffect(() => {
    getClasses().then(r => { const l = arrOf(r); setClasses(l); if (l[0]) setClassId(String(l[0].id)); }).catch(() => {});
    getTerms().then(r => { const l = arrOf(r); setTerms(l); if (l.length) setTermId(String((l.find(t=>Number(t.is_current)===1)||l[l.length-1]).id)); }).catch(() => {});
  }, []);

  // Load roster + any attendance already saved for this class/date/term.
  useEffect(() => {
    if (!classId || !termId || !date) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      getStudents({ class_id: classId, per_page: 100 }).then(r => arrOf(r, "students").map(normStudent)).catch(() => []),
      getAttendance(classId, date, termId).then(r => arrOf(r)).catch(() => []),
    ]).then(([roster, existing]) => {
      if (cancelled) return;
      setStudents(roster);
      const byId = {};
      existing.forEach(a => { byId[a.student_id] = { status:a.status||"", comment:a.comment||"", dismissTime:a.dismiss_time||"" }; });
      const recs = {};
      roster.forEach(s => { recs[s.id] = byId[s.id] || { status:"", comment:"", dismissTime:"" }; });
      setRecords(recs);
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [classId, termId, date]);

  const setField = (id, key, val) => setRecords(p => ({ ...p, [id]: { ...p[id], [key]: val } }));
  const countBy  = prefix => Object.values(records).filter(r => r.status?.startsWith(prefix)).length;
  const totalMarked = Object.values(records).filter(r => r.status).length;

  const save = async () => {
    const recs = students.filter(s => records[s.id]?.status).map(s => ({
      student_id: s.id, status: records[s.id].status,
      dismiss_time: records[s.id].dismissTime || null, comment: records[s.id].comment || null, method:"manual",
    }));
    if (!recs.length) { flash("Mark at least one student first."); return; }
    setSaving(true);
    try {
      const res = await submitAttendance(recs, Number(classId), Number(termId), date);
      flash(`Attendance saved for ${res?.data?.saved ?? recs.length} student(s).`);
    } catch (err) { flash(err?.message || err?.data?.error || "Save failed."); }
    finally { setSaving(false); }
  };

  const applyQR = scanned => {
    setRecords(p => { const n = { ...p }; scanned.forEach(sc => { if (n[sc.id]) n[sc.id] = { ...n[sc.id], status:"present" }; }); return n; });
    setModal(null);
  };

  const statusBorderColor = s => ({
    present:"#2ECC9A", "absent-excused":"#3B82F6", "absent-unexcused":"#EF4444",
    late:"#F59E0B", "late-excused":"#3B82F6", "early-dismissal":"#F97316",
  })[s] || C.border;

  return (
    <div className="fi">
      {/* Toolbar */}
      <div style={{ display:"flex", gap:10, marginBottom:16, flexWrap:"wrap", alignItems:"flex-end" }}>
        <div style={{ display:"flex", gap:2, background:"#F1F5F9", borderRadius:10, padding:4, alignSelf:"center" }}>
          {[["manual","✏️ Manual"],["qr","📷 QR Code"],["biometric","👆 Biometric"]].map(([v,l]) => (
            <button key={v} onClick={() => { setMethod(v); if (v !== "manual") setModal(v); }}
              style={{ padding:"6px 14px", borderRadius:8, border:"none", fontSize:12, fontWeight:600, cursor:"pointer",
                background:method===v?C.surface:"transparent", color:method===v?C.text:C.textMid,
                boxShadow:method===v?"0 1px 4px rgba(0,0,0,.08)":"none", transition:"all .15s" }}>{l}</button>
          ))}
        </div>
        <Sel label="Class" value={classId} onChange={setClassId} options={classes.map(c => ({ value:String(c.id), label:c.name }))} style={{ width:150 }}/>
        <Sel label="Term"  value={termId}  onChange={setTermId}  options={terms.map(t => ({ value:String(t.id), label:t.year_name?`${t.name} · ${t.year_name}`:t.name }))} style={{ width:170 }}/>
        <div style={{ display:"flex", flexDirection:"column", gap:4 }}>
          <label style={{ fontSize:11, fontWeight:700, color:C.textMid, letterSpacing:".4px", textTransform:"uppercase" }}>Date</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)}
            onClick={e => e.target.showPicker?.()} onFocus={e => e.target.showPicker?.()}
            style={{ padding:"8px 12px", borderRadius:8, border:`1px solid ${C.border}`, fontSize:13, outline:"none", background:C.surface, color:C.text, cursor:"pointer", colorScheme:"light" }}/>
        </div>
        <div style={{ marginLeft:"auto", display:"flex", gap:9, alignSelf:"center" }}>
          <Btn variant="primary" disabled={saving || totalMarked===0} onClick={save}>{saving?"Saving…":`✅ Submit (${totalMarked}/${students.length})`}</Btn>
        </div>
      </div>

      {/* Stats strip */}
      <div style={{ display:"flex", gap:10, marginBottom:16, flexWrap:"wrap" }}>
        {[["Present",countBy("present"),C.accent],["Absent",countBy("absent"),C.coral],["Late",countBy("late"),C.amber],["Early Dismiss",countBy("early-dismissal"),C.orange],["Unmarked",Math.max(0,students.length-totalMarked),C.textMuted]].map(([l,v,col]) => (
          <div key={l} style={{ flex:1, minWidth:90, padding:"11px 13px", background:col+"14", borderRadius:10, border:`1px solid ${col}28` }}>
            <div style={{ fontSize:20, fontWeight:700, color:col }}>{v}</div>
            <div style={{ fontSize:10, color:C.textMuted, marginTop:2 }}>{l}</div>
          </div>
        ))}
      </div>

      {/* Register */}
      <Card style={{ padding:0 }}>
        {loading ? (
          <div style={{ padding:"50px", textAlign:"center", fontSize:12, color:C.textMuted }}>Loading register…</div>
        ) : students.length === 0 ? (
          <div style={{ padding:"40px", textAlign:"center", fontSize:12, color:C.textMuted }}>{classId ? "No students in this class." : "Select a class to take attendance."}</div>
        ) : students.map((s, i) => {
          const rec = records[s.id] || { status:"", comment:"", dismissTime:"" };
          const isED = rec.status === "early-dismissal";
          return (
            <div key={s.id} style={{ borderBottom: i < students.length-1 ? `1px solid ${C.border}` : "none", padding:"12px 18px" }}>
              <div style={{ display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
                <Avatar initials={s.avatar} size={32} color={C.accent}/>
                <div style={{ minWidth:150 }}>
                  <div style={{ fontSize:13, fontWeight:600 }}>{s.name}</div>
                  <div style={{ fontSize:10, color:C.textMuted }}>{s.student_id || s.id}</div>
                </div>

                {/* Status dropdown (explicit dark text so options stay legible) */}
                <select value={rec.status} onChange={e => setField(s.id, "status", e.target.value)}
                  style={{ padding:"6px 10px", borderRadius:8, border:`1.5px solid ${rec.status ? statusBorderColor(rec.status) : C.border}`,
                    fontSize:12, outline:"none", background:rec.status?C.accentLight:C.surface, color:C.text,
                    fontFamily:"Sora,sans-serif", cursor:"pointer", flex:1, minWidth:200 }}>
                  <option value="" style={{ color:C.text, background:"#fff" }}>— Mark attendance —</option>
                  {STATUS_OPTS.map(o => <option key={o.value} value={o.value} style={{ color:C.text, background:"#fff" }}>{o.label}</option>)}
                </select>

                {isED && (
                  <input type="time" value={rec.dismissTime} onChange={e => setField(s.id, "dismissTime", e.target.value)}
                    style={{ padding:"6px 10px", borderRadius:8, border:`1px solid ${C.orange}`, fontSize:12, outline:"none", background:C.orangeLight, color:C.text, width:110 }}/>
                )}

                {rec.status && (
                  <Badge color={{ present:"green","absent-excused":"blue","absent-unexcused":"red",late:"amber","late-excused":"blue","early-dismissal":"orange" }[rec.status]||"gray"} size="sm">
                    {STATUS_OPTS.find(o => o.value === rec.status)?.label.replace(/^[^\s]+\s/, "")}
                  </Badge>
                )}
              </div>

              <div style={{ marginTop:7, marginLeft:44 }}>
                <input value={rec.comment} onChange={e => setField(s.id, "comment", e.target.value)}
                  placeholder="Optional comment — reason, medical note, parent call…"
                  style={{ width:"100%", maxWidth:560, padding:"5px 10px", borderRadius:7, border:`1px solid ${C.border}`, fontSize:11,
                    outline:"none", color:C.textMid, fontFamily:"Sora,sans-serif", background:"#FAFAFA" }}
                  onFocus={e => e.target.style.borderColor = C.accent}
                  onBlur={e  => e.target.style.borderColor = C.border}/>
              </div>
            </div>
          );
        })}
      </Card>

      {/* Bottom submit — mirrors the toolbar button so long registers don't require scrolling back up. */}
      {students.length > 0 && (
        <div style={{ display:"flex", justifyContent:"flex-end", marginTop:16 }}>
          <Btn variant="primary" disabled={saving || totalMarked===0} onClick={save}>{saving?"Saving…":`✅ Submit (${totalMarked}/${students.length})`}</Btn>
        </div>
      )}

      {toast && <div style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600,boxShadow:"0 8px 28px rgba(0,0,0,.2)",borderLeft:`4px solid ${C.accent}`}}>{toast}</div>}
      {modal==="qr"        && <Modal title="📷 QR Code Scanner"   onClose={() => setModal(null)} width={500}><QRScanner      onClose={() => setModal(null)} onScan={applyQR}/></Modal>}
      {modal==="biometric" && <Modal title="👆 Biometric Scanner" onClose={() => setModal(null)} width={400}><BiometricModal onClose={() => setModal(null)} onDone={() => setModal(null)}/></Modal>}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// GRADES  — CA types, psychomotor, affective, comments, cumulative, report card
// ═══════════════════════════════════════════════════════════════════════════════
const PSYCHOMOTOR =["Handwriting","Drawing / Craft","Physical Education","Music","Practical Skills","Participation","Leadership","Team Work","Public Speaking"];
const AFFECTIVE   = ["Punctuality","Neatness","Attentiveness","Honesty","Cooperation","Diligence","Relationship with Others"];
const gradeLabel  = v => v>=75?"A1":v>=70?"B2":v>=65?"B3":v>=60?"C4":v>=55?"C5":v>=50?"C6":v>=45?"D7":v>=40?"E8":"F9";
const gradeColor  = g => g.startsWith("A")?"green":g.startsWith("B")?"blue":g.startsWith("C")?"amber":"red";
// Single-letter grade colour (report-card scale A–F).
const letterColor = g => ({A:"green",B:"blue",C:"amber",D:"amber",E:"red",F:"red"}[g]||"gray");
const ordinal     = n => { if(n==null) return "—"; const s=["th","st","nd","rd"],v=n%100; return n+(s[(v-20)%10]||s[v]||s[0]); };
// Report sheets use a serif face for a formal, printed-document feel.
const RC_FONT = "'Georgia','Times New Roman',Cambria,serif";
// Report-card table cell styles — bolder/larger for legibility on the printed sheet.
const rcThL = { padding:"9px 11px", fontSize:11.5, fontWeight:800, color:C.text, textTransform:"uppercase", letterSpacing:".3px", textAlign:"left", border:`1px solid ${C.border}` };
const rcThC = { ...rcThL, textAlign:"center" };
const rcTd  = { padding:"8px 10px", fontSize:13.5, fontWeight:600, color:C.text, border:`1px solid ${C.border}` };
const rcTdC = { ...rcTd, textAlign:"center" };

// A single printable report sheet. Rendered one-per-student inside a print-only
// container so single and bulk printing share exactly the same layout.
const ReportSheet = ({ rc }) => {
  if (!rc) return null;
  const cg = !!rc.cgpa_enabled; const cgScale = Number(rc.cgpa_scale) || 5;   // CGPA grading on?
  const hasAttendance = (rc.attendance?.total_days > 0) || (rc.attendance?.present > 0) || (rc.attendance?.absent > 0);
  // Print scale shrinks as the sheet gets taller (more subjects/traits) so it
  // always lands on ONE page; .report-page below clips as a last-resort guard.
  const rows = (rc.subjects?.length || 0) + (hasAttendance ? 3 : 0) + (rc.behaviour?.length ? 2 : 0);
  const zoom = Math.max(0.4, Math.min(0.85, 0.74 * 17 / Math.max(rows, 17)));
  return (
    <div className="report-page">
    <Card className="print-area report-sheet" style={{ maxWidth:820, margin:"0 auto 18px", border:"2px solid "+C.border, fontFamily:RC_FONT, color:C.text, "--rc-zoom":zoom }}>
      {/* Header — school logo + name, then report-card band */}
      <div style={{ borderBottom:`2px solid ${C.navy}`, paddingBottom:12, marginBottom:14 }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:14 }}>
          {rc.school?.logo_url && <img src={rc.school.logo_url} alt="" style={{ height:92, width:92, objectFit:"contain", flexShrink:0 }}/>}
          <div style={{ textAlign:"center" }}>
            <div style={{ fontSize:22, fontWeight:800, color:C.navy, lineHeight:1.15 }}>{rc.school?.name || "—"}</div>
            {rc.school?.motto && <div style={{ fontSize:10, fontStyle:"italic", color:C.textMid }}>{rc.school.motto}</div>}
            {rc.school?.address && <div style={{ fontSize:10, color:C.textMuted, marginTop:2 }}>{rc.school.address}{rc.school.phone?` · ${rc.school.phone}`:""}</div>}
          </div>
        </div>
        <div style={{ textAlign:"center", marginTop:10 }}>
          <span style={{ display:"inline-block", background:C.navy, color:"#fff", fontSize:11, fontWeight:700, letterSpacing:".8px", padding:"4px 16px", borderRadius:20 }}>TERMLY REPORT SHEET</span>
          <div style={{ fontSize:11, color:C.textMid, marginTop:5 }}>Academic Session: {rc.term?.year || "—"}</div>
        </div>
      </div>
      {/* Student row — single horizontal table */}
      <table style={{ width:"100%", borderCollapse:"collapse", marginBottom:12 }}>
        <thead>
          <tr style={{ background:"#F8FAFC" }}>
            <th style={rcThL}>Student's Name</th>
            <th style={rcThC}>Class</th>
            <th style={rcThC}>Term</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ ...rcTd, fontWeight:700 }}>{rc.student?.name || "—"}</td>
            <td style={{ ...rcTdC, fontWeight:700 }}>{rc.student?.class_name || "—"}</td>
            <td style={{ ...rcTdC, fontWeight:700 }}>{rc.term?.name || "—"}</td>
          </tr>
        </tbody>
      </table>
      {/* Scholastic table */}
      <table style={{ width:"100%", borderCollapse:"collapse", marginBottom:12 }}>
        <thead>
          <tr style={{ background:"#F8FAFC" }}>
            <th style={rcThL}>Subject</th>
            <th style={rcThC}>C.A.<br/><span style={{ fontWeight:400 }}>(40)</span></th>
            <th style={rcThC}>Exam<br/><span style={{ fontWeight:400 }}>(60)</span></th>
            <th style={rcThC}>Total<br/><span style={{ fontWeight:400 }}>(100)</span></th>
            <th style={rcThC}>Grade</th>
            {cg && <th style={rcThC}>Point</th>}
            <th style={rcThC}>Position</th>
            <th style={rcThC}>Highest</th>
            <th style={rcThC}>Lowest</th>
          </tr>
        </thead>
        <tbody>
          {rc.subjects?.length ? rc.subjects.map(s => (
            <tr key={s.subject}>
              <td style={{ ...rcTd, fontWeight:600 }}>{s.subject}</td>
              <td style={rcTdC}>{s.ca}</td>
              <td style={rcTdC}>{s.exam}</td>
              <td style={{ ...rcTdC, fontWeight:700 }}>{s.total}</td>
              <td style={rcTdC}><Badge color={letterColor(s.grade)} size="sm">{s.grade}</Badge></td>
              {cg && <td style={{ ...rcTdC, fontWeight:700 }}>{s.point != null ? Number(s.point).toFixed(2) : "—"}</td>}
              <td style={rcTdC}>{ordinal(s.position)}</td>
              <td style={{ ...rcTdC, background:C.accentLight }}>{s.highest}</td>
              <td style={{ ...rcTdC, background:C.coralLight }}>{s.lowest}</td>
            </tr>
          )) : <tr><td colSpan={cg?9:8} style={{ ...rcTdC, color:C.textMuted, padding:"16px" }}>No grades recorded for this term.</td></tr>}
        </tbody>
      </table>
      {/* Overall summary — single horizontal table */}
      <table style={{ width:"100%", borderCollapse:"collapse", marginBottom:14 }}>
        <thead>
          <tr style={{ background:"#F8FAFC" }}>
            {["Overall Marks","Percentage","Grade",...(cg?["GPA"]:[]),"Position in Class","Class Highest","Class Lowest"]
              .map(h => <th key={h} style={{ ...rcThC, fontSize:9 }}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ ...rcTdC, fontWeight:700 }}>{rc.overall?.total} / {rc.overall?.max}</td>
            <td style={{ ...rcTdC, fontWeight:700 }}>{rc.overall?.percentage}%</td>
            <td style={rcTdC}><Badge color={letterColor(rc.overall?.grade)} size="sm">{rc.overall?.grade}</Badge></td>
            {cg && <td style={{ ...rcTdC, fontWeight:800, color:C.accentDark }}>{rc.overall?.gpa != null ? Number(rc.overall.gpa).toFixed(2) : "—"} / {cgScale.toFixed(1)}</td>}
            <td style={{ ...rcTdC, fontWeight:700 }}>{ordinal(rc.overall?.position)} of {rc.class_size}</td>
            <td style={{ ...rcTdC, background:C.accentLight }}>{rc.overall?.class_highest}%</td>
            <td style={{ ...rcTdC, background:C.coralLight }}>{rc.overall?.class_lowest}%</td>
          </tr>
        </tbody>
      </table>
      {/* Behaviour — single horizontal table (traits as columns) */}
      <div style={{ marginBottom: hasAttendance ? 10 : 14 }}>
        <div style={{ background:"#F8FAFC", padding:"7px 10px", fontSize:10, fontWeight:700, textTransform:"uppercase", border:`1px solid ${C.border}`, borderBottom:"none", borderTopLeftRadius:8, borderTopRightRadius:8 }}>Affective Traits / Behavioural Assessment</div>
        {rc.behaviour?.length ? (
          <table style={{ width:"100%", borderCollapse:"collapse" }}>
            <thead>
              <tr style={{ background:"#F8FAFC" }}>
                {rc.behaviour.map((b,i) => <th key={i} style={{ ...rcThC, fontSize:9 }}>{b.trait}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                {rc.behaviour.map((b,i) => <td key={i} style={{ ...rcTdC, fontWeight:700 }}>{b.score != null ? `${b.score}/5` : (b.rating || "—")}</td>)}
              </tr>
            </tbody>
          </table>
        ) : <div style={{ padding:"14px 10px", fontSize:11, color:C.textMuted, textAlign:"center", border:`1px solid ${C.border}` }}>No behavioural records.</div>}
      </div>
      {/* Attendance — single horizontal table */}
      {hasAttendance && (
        <div style={{ marginBottom:14 }}>
          <div style={{ background:"#F8FAFC", padding:"7px 10px", fontSize:10, fontWeight:700, textTransform:"uppercase", border:`1px solid ${C.border}`, borderBottom:"none", borderTopLeftRadius:8, borderTopRightRadius:8 }}>Attendance</div>
          <table style={{ width:"100%", borderCollapse:"collapse" }}>
            <thead>
              <tr style={{ background:"#F8FAFC" }}>
                {["Times School Opened","Times Present","Times Absent","Attendance %"].map(h => <th key={h} style={{ ...rcThC, fontSize:9 }}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ ...rcTdC, fontWeight:700 }}>{rc.attendance?.total_days}</td>
                <td style={{ ...rcTdC, fontWeight:700 }}>{rc.attendance?.present}</td>
                <td style={{ ...rcTdC, fontWeight:700 }}>{rc.attendance?.absent ?? "—"}</td>
                <td style={{ ...rcTdC, fontWeight:700 }}>{rc.attendance?.percentage}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {/* Comments */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:8 }}>
        {[["Class Teacher's Remark", rc.comments?.teacher_comment],["Head Teacher's Remark", rc.comments?.principal_comment]].map(([title,text]) => (
          <div key={title} style={{ padding:"10px 12px", borderRadius:9, background:"#F8FAFC", border:`1px solid ${C.border}` }}>
            <div style={{ fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase", marginBottom:5 }}>{title}</div>
            <div style={{ fontSize:12, lineHeight:1.6, color:C.textMid, minHeight:34 }}>{text || <span style={{ color:C.textMuted }}>—</span>}</div>
          </div>
        ))}
      </div>
      {/* Grading scale */}
      <div style={{ fontSize:10, color:C.textMuted, borderTop:`1px solid ${C.border}`, paddingTop:8, marginTop:6 }}>
        Grading Scale: A (70–100%) · B (60–69%) · C (50–59%) · D (45–49%) · E (40–44%) · F (0–39%)
      </div>
    </Card>
    </div>
  );
};

// Rating scale 5 (Excellent) → 1 (Poor). Values stored are the numbers.
const TraitSel = ({ value, onChange }) => (
  <select value={value||""} onChange={e => onChange(e.target.value)}
    style={{ padding:"6px 10px", borderRadius:7, border:`1px solid ${C.border}`, fontSize:13, fontWeight:600,
             outline:"none", background:C.surface, color:C.text, cursor:"pointer", minWidth:56, textAlign:"center",
             fontFamily:"Sora,sans-serif" }}>
    <option value="" style={{ color:C.text, background:"#fff" }}>—</option>
    {[5,4,3,2,1].map(r => <option key={r} value={r} style={{ color:C.text, background:"#fff" }}>{r}</option>)}
  </select>
);

// Best-effort JSON parse for AI output: strips ``` fences and slices to the
// outermost array/object so a stray sentence before/after JSON doesn't break it.
const parseJsonLoose = raw => {
  if (!raw) return null;
  let s = String(raw).replace(/```json|```/gi, "").trim();
  try { return JSON.parse(s); } catch { /* fall through */ }
  const a = s.indexOf("["), b = s.lastIndexOf("]");
  const o = s.indexOf("{"), p = s.lastIndexOf("}");
  const start = a >= 0 ? a : o, end = a >= 0 ? b : p;
  if (start >= 0 && end > start) { try { return JSON.parse(s.slice(start, end + 1)); } catch { /* noop */ } }
  return null;
};

// ── Document export (no external deps) ──────────────────────────────────────────
const escHtml = s => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
// Minimal Markdown → HTML for AI output (headings, bold, bullet lists, paragraphs).
const mdToHtml = md => {
  const lines = String(md ?? "").split("\n");
  let html = "", inList = false;
  const inline = t => escHtml(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");
  for (const raw of lines) {
    const l = raw.trim();
    if (/^[-*]\s+/.test(l)) { if (!inList) { html += "<ul>"; inList = true; } html += `<li>${inline(l.replace(/^[-*]\s+/, ""))}</li>`; continue; }
    if (inList) { html += "</ul>"; inList = false; }
    if (/^###\s+/.test(l))      html += `<h3>${inline(l.replace(/^###\s+/, ""))}</h3>`;
    else if (/^##\s+/.test(l))  html += `<h2>${inline(l.replace(/^##\s+/, ""))}</h2>`;
    else if (/^#\s+/.test(l))   html += `<h1>${inline(l.replace(/^#\s+/, ""))}</h1>`;
    else if (l === "")          html += "";
    else                        html += `<p>${inline(l)}</p>`;
  }
  if (inList) html += "</ul>";
  return html;
};
const exportDocHtml = (title, bodyHtml) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(title)}</title>
<style>body{font-family:Georgia,'Times New Roman',serif;line-height:1.6;color:#111;max-width:820px;margin:28px auto;padding:0 22px}
h1{font-size:22px}h2{font-size:17px;margin:20px 0 6px}h3{font-size:15px;margin:16px 0 4px}
.q{margin:0 0 12px}.opt{margin:2px 0 2px 20px}.mk{color:#666;font-size:12px}hr{border:none;border-top:1px solid #ccc;margin:16px 0}
ul{margin:6px 0 6px 22px}</style></head><body>${bodyHtml}</body></html>`;
// Word: an HTML-based .doc blob (Word opens it natively) — no library needed.
const downloadDoc = (filename, title, bodyHtml) => {
  const blob = new Blob(["﻿", exportDocHtml(title, bodyHtml)], { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename.endsWith(".doc") ? filename : filename + ".doc";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
// PDF: open a print window; the user picks "Save as PDF" in the print dialog.
const printDocPdf = (title, bodyHtml) => {
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.write(exportDocHtml(title, bodyHtml));
  w.document.close(); w.focus();
  setTimeout(() => { try { w.print(); } catch { /* noop */ } }, 350);
  return true;
};

// Pull an array out of the {status,data,message} envelope, by key or directly.
const arrOf = (res, key) => Array.isArray(res?.data?.[key]) ? res.data[key]
                         : Array.isArray(res?.data) ? res.data
                         : Array.isArray(res) ? res : [];

// ── Broadsheet ───────────────────────────────────────────────────────────────
// A whole-class results sheet for one term: per-subject CA + exam split, overall
// total / percentage / grade, ranked by position. Viewable and downloadable (xlsx).
const gradeColorFor = g => g==="A"?C.accentDark : g==="B"?C.accent : g==="C"?C.amber : g==="F"?C.coral : C.textMid;
const BroadsheetTab = ({ flash, classOptions }) => {
  const [terms,setTerms]=useState([]);
  const [classId,setClassId]=useState("");
  const [termId,setTermId]=useState("");
  const [data,setData]=useState(null);
  const [loading,setLoading]=useState(false);
  const [downloading,setDownloading]=useState(false);

  useEffect(()=>{ getTerms().then(r=>{ const l=arrOf(r); setTerms(l); if(l.length) setTermId(String((l.find(t=>Number(t.is_current)===1)||l[l.length-1]).id)); }).catch(()=>{}); },[]);
  useEffect(()=>{ if(!classId && classOptions?.length) setClassId(String(classOptions[0].value)); },[classOptions,classId]);

  useEffect(()=>{
    if(!classId||!termId){ setData(null); return; }
    let live=true; setLoading(true);
    getBroadsheet(Number(classId),Number(termId))
      .then(r=>{ if(live) setData(r?.data ?? r); })
      .catch(err=>{ if(live){ setData(null); flash(err?.message||err?.error||"Could not load broadsheet."); } })
      .finally(()=>{ if(live) setLoading(false); });
    return ()=>{ live=false; };
  },[classId,termId]);

  const subjects = data?.subjects || [];
  const rows = [...(data?.rows || [])].sort((a,b)=>a.position-b.position);
  const fmt = n => (n===null||n===undefined||n==="") ? "–" : n;

  const download = async () => {
    if(!data || !rows.length) return;
    setDownloading(true);
    try{
      const mod = await import("xlsx");
      const XLSX = mod?.utils ? mod : (mod?.default || mod);
      if(!XLSX?.utils) throw new Error("Spreadsheet export failed to load. Please retry.");
      const cg = !!data?.cgpa?.enabled;
      const h1=["Adm No","Student","Father/Guardian"], h2=["","",""];
      subjects.forEach(s=>{ h1.push(s.name,""); h2.push("CA","Exam"); });
      h1.push("Total","%","Grade","Position"); h2.push("","","","");
      if(cg){ h1.push("GPA"); h2.push(""); }
      const aoa=[h1,h2];
      rows.forEach(r=>{
        const row=[r.admission, r.name, r.guardian||""];
        subjects.forEach(s=>{ const c=r.subjects?.[s.id]||{}; row.push(c.ca ?? "", c.exam ?? ""); });
        row.push(r.total, r.percentage, r.grade, r.position);
        if(cg) row.push(r.gpa ?? "");
        aoa.push(row);
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const merges=[{s:{r:0,c:0},e:{r:1,c:0}},{s:{r:0,c:1},e:{r:1,c:1}},{s:{r:0,c:2},e:{r:1,c:2}}];
      subjects.forEach((s,i)=>{ const c=3+i*2; merges.push({s:{r:0,c},e:{r:0,c:c+1}}); });
      const tail=3+subjects.length*2;
      for(let k=0;k<(cg?5:4);k++) merges.push({s:{r:0,c:tail+k},e:{r:1,c:tail+k}});
      ws["!merges"]=merges;
      ws["!cols"]=[{wch:12},{wch:24},{wch:22},...subjects.flatMap(()=>[{wch:6},{wch:6}]),{wch:8},{wch:7},{wch:7},{wch:9},...(cg?[{wch:7}]:[])];
      const wb=XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb,ws,"Broadsheet");
      const clean=s=>String(s||"").replace(/[^\w-]+/g,"_");
      XLSX.writeFile(wb, `Broadsheet_${clean(data.class?.name)}_${clean(data.term?.name)}.xlsx`);
    }catch(err){ flash(err?.message||"Download failed."); }
    finally{ setDownloading(false); }
  };

  const thBase={ padding:"8px 10px", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase", background:"#F1F5F9", borderBottom:`1px solid ${C.border}`, whiteSpace:"nowrap" };

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:14 }} className="fi">
      <div className="no-print" style={{ display:"flex", gap:10, alignItems:"flex-end", flexWrap:"wrap" }}>
        <Sel label="Class" value={classId} onChange={setClassId} options={classOptions} style={{ width:180 }}/>
        <Sel label="Term"  value={termId}  onChange={setTermId}  options={terms.map(t=>({value:String(t.id),label:t.year_name?`${t.name} · ${t.year_name}`:t.name}))} style={{ width:190 }}/>
        <div style={{ marginLeft:"auto", display:"flex", gap:8 }}>
          <Btn variant="secondary" size="sm" onClick={printSheet} disabled={!rows.length}>🖨 Print</Btn>
          <Btn variant="primary" size="sm" onClick={download} disabled={downloading || !rows.length}>{downloading?"Preparing…":"⬇ Download Excel"}</Btn>
        </div>
      </div>

      {data && (
        <div style={{ fontSize:13, fontWeight:700, color:C.text }}>
          {data.class?.name} · {data.term?.name}{data.term?.year?` · ${data.term.year}`:""}
          <span style={{ fontWeight:400, color:C.textMuted, marginLeft:8, fontSize:12 }}>({rows.length} students · a subject with no score/0 is treated as not offered)</span>
        </div>
      )}

      <Card style={{ padding:0, overflow:"auto", maxHeight:"74vh" }}>
        {loading ? (
          <div style={{ padding:"40px", textAlign:"center", fontSize:12, color:C.textMuted }}>Loading…</div>
        ) : !data ? (
          <div style={{ padding:"40px", textAlign:"center", fontSize:12, color:C.textMuted }}>Select a class and term.</div>
        ) : rows.length===0 ? (
          <div style={{ padding:"40px", textAlign:"center", fontSize:12, color:C.textMuted }}>No students in this class.</div>
        ) : subjects.length===0 ? (
          <div style={{ padding:"40px", textAlign:"center", fontSize:12, color:C.textMuted }}>No subjects/grades recorded for this class this term.</div>
        ) : (
          <table style={{ borderCollapse:"collapse", fontSize:12, minWidth:"100%" }}>
            <thead>
              <tr>
                <th rowSpan={2} style={{ ...thBase, textAlign:"left", position:"sticky", top:0, left:0, zIndex:5 }}>Adm No</th>
                <th rowSpan={2} style={{ ...thBase, textAlign:"left", position:"sticky", top:0, left:0, zIndex:5 }}>Student</th>
                <th rowSpan={2} style={{ ...thBase, textAlign:"left", position:"sticky", top:0, zIndex:4 }}>Father/Guardian</th>
                {subjects.map(s=>(
                  <th key={s.id} colSpan={2} style={{ ...thBase, textAlign:"center", position:"sticky", top:0, zIndex:4, borderLeft:`1px solid ${C.border}` }}>{s.name}</th>
                ))}
                <th rowSpan={2} style={{ ...thBase, textAlign:"center", position:"sticky", top:0, zIndex:4, borderLeft:`2px solid ${C.border}` }}>Total</th>
                <th rowSpan={2} style={{ ...thBase, textAlign:"center", position:"sticky", top:0, zIndex:4 }}>%</th>
                <th rowSpan={2} style={{ ...thBase, textAlign:"center", position:"sticky", top:0, zIndex:4 }}>Grade</th>
                {data.cgpa?.enabled && <th rowSpan={2} style={{ ...thBase, textAlign:"center", position:"sticky", top:0, zIndex:4 }}>GPA{data.cgpa?.scale?` /${Number(data.cgpa.scale).toFixed(1)}`:""}</th>}
                <th rowSpan={2} style={{ ...thBase, textAlign:"center", position:"sticky", top:0, zIndex:4 }}>Pos</th>
              </tr>
              <tr>
                {subjects.map(s=>(
                  <Fragment key={s.id}>
                    <th style={{ ...thBase, top:31, textAlign:"center", position:"sticky", zIndex:3, fontSize:9, borderLeft:`1px solid ${C.border}` }}>CA</th>
                    <th style={{ ...thBase, top:31, textAlign:"center", position:"sticky", zIndex:3, fontSize:9 }}>Exam</th>
                  </Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r,idx)=>(
                <tr key={r.student_id} style={{ borderBottom:`1px solid ${C.border}`, background: idx%2?"#FAFCFE":C.surface }}>
                  <td style={{ padding:"7px 10px", position:"sticky", left:0, zIndex:2, background:"inherit", fontWeight:600, whiteSpace:"nowrap" }}>{r.admission}</td>
                  <td style={{ padding:"7px 10px", position:"sticky", left:0, zIndex:2, background:"inherit", fontWeight:600, whiteSpace:"nowrap" }}>{r.name}</td>
                  <td style={{ padding:"7px 10px", color:C.textMid, whiteSpace:"nowrap" }}>{r.guardian || "—"}</td>
                  {subjects.map(s=>{ const c=r.subjects?.[s.id]||{}; return (
                    <Fragment key={s.id}>
                      <td style={{ padding:"7px 8px", textAlign:"center", borderLeft:`1px solid ${C.border}` }}>{fmt(c.ca)}</td>
                      <td style={{ padding:"7px 8px", textAlign:"center" }}>{fmt(c.exam)}</td>
                    </Fragment>
                  ); })}
                  <td style={{ padding:"7px 9px", textAlign:"center", fontWeight:700, borderLeft:`2px solid ${C.border}` }}>{r.total}</td>
                  <td style={{ padding:"7px 9px", textAlign:"center" }}>{r.percentage}%</td>
                  <td style={{ padding:"7px 9px", textAlign:"center", fontWeight:700, color:gradeColorFor(r.grade) }}>{r.grade}</td>
                  {data.cgpa?.enabled && <td style={{ padding:"7px 9px", textAlign:"center", fontWeight:800, color:C.accentDark }}>{r.gpa ?? "—"}</td>}
                  <td style={{ padding:"7px 9px", textAlign:"center", fontWeight:700 }}>{r.position}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
};

// ── Report-card attendance totals ───────────────────────────────────────────────
// Teachers enter, per student per term: times present, times absent, and the number
// of times the school opened. These feed the report card's Attendance box.
const AttendanceSummaryTab = ({ flash }) => {
  const [classes,setClasses]=useState([]);
  const [terms,setTerms]=useState([]);
  const [classId,setClassId]=useState("");
  const [termId,setTermId]=useState("");
  const [students,setStudents]=useState([]);
  const [vals,setVals]=useState({});   // studentId -> { present, absent, days_opened }
  const [openedAll,setOpenedAll]=useState("");
  const [loading,setLoading]=useState(false);
  const [saving,setSaving]=useState(false);

  useEffect(()=>{
    getClasses().then(r=>{ const l=arrOf(r); setClasses(l); if(l[0]) setClassId(String(l[0].id)); }).catch(()=>{});
    getTerms().then(r=>{ const l=arrOf(r); setTerms(l); if(l.length) setTermId(String((l.find(t=>Number(t.is_current)===1)||l[l.length-1]).id)); }).catch(()=>{});
  },[]);

  // Pull the roster + any saved totals for the selected class/term.
  const reload=async()=>{
    if(!classId||!termId) return [];
    setLoading(true);
    try{
      const [roster,summary]=await Promise.all([
        getStudents({class_id:classId,per_page:100}).then(r=>arrOf(r,"students").map(normStudent)).catch(()=>[]),
        getTermAttendance(classId,termId).then(r=>arrOf(r)).catch(()=>[]),
      ]);
      setStudents(roster);
      const byId={}; summary.forEach(a=>{ byId[a.student_id]={ present:a.present??"", absent:a.absent??"", days_opened:a.days_opened??"" }; });
      const v={}; roster.forEach(s=>{ v[s.id]=byId[s.id]||{ present:"", absent:"", days_opened:"" }; });
      setVals(v);
      return roster;
    } finally { setLoading(false); }
  };

  useEffect(()=>{ let live=true; (async()=>{ await reload(); if(!live){/*noop*/} })(); return ()=>{ live=false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[classId,termId]);

  // Set one field and, whenever "days school opened" is known, auto-fill the
  // complementary field: present ⇄ absent always sum to the days opened.
  const set=(id,k,val)=>setVals(p=>{
    const cur={...(p[id]||{}), [k]:val};
    const opened=cur.days_opened===""||cur.days_opened==null ? null : Number(cur.days_opened);
    const inRange=x=> x!==null && Number.isFinite(x) && x>=0 && (opened==null || x<=opened);
    if(opened!=null && Number.isFinite(opened)){
      if(k==="present"){
        const pr=val===""?null:Number(val);
        if(inRange(pr)) cur.absent=String(opened-pr);
      } else if(k==="absent"){
        const ab=val===""?null:Number(val);
        if(inRange(ab)) cur.present=String(opened-ab);
      } else if(k==="days_opened"){
        // Days-opened changed for this row: recompute absent from present if set.
        const pr=cur.present===""?null:Number(cur.present);
        if(inRange(pr)) cur.absent=String(opened-pr);
      }
    }
    return {...p,[id]:cur};
  });

  // Apply the one "school opened" figure to every student, recomputing absent
  // from any present count already entered.
  const applyOpenedToAll=()=>{ if(openedAll==="") return; const opened=Number(openedAll); setVals(p=>{ const n={...p}; students.forEach(s=>{ const cur={...(n[s.id]||{}), days_opened:openedAll}; const pr=cur.present===""||cur.present==null?null:Number(cur.present); if(pr!=null&&Number.isFinite(pr)&&pr>=0&&pr<=opened) cur.absent=String(opened-pr); n[s.id]=cur; }); return n; }); };

  const save=async()=>{
    const records=students.map(s=>({ student_id:s.id, ...(vals[s.id]||{}) }));
    setSaving(true);
    try{
      await saveTermAttendance(Number(classId),Number(termId),records);
      await reload();                 // re-pull so the grid reflects what actually persisted
      flash("Attendance totals saved.");
    }
    catch(err){ flash(err?.message || err?.data?.error || "Save failed."); }
    finally{ setSaving(false); }
  };

  const numInput=(id,k,ph)=>(
    <input type="number" min="0" value={vals[id]?.[k] ?? ""} onChange={e=>set(id,k,e.target.value)} placeholder={ph}
      style={{ width:"100%", padding:"6px 8px", borderRadius:7, border:`1px solid ${C.border}`, fontSize:13, outline:"none", textAlign:"center", color:C.text, background:C.surface }}/>
  );

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
      <div style={{ display:"flex", gap:10, alignItems:"flex-end", flexWrap:"wrap" }}>
        <Sel label="Class" value={classId} onChange={setClassId} options={classes.map(c=>({value:String(c.id),label:c.name}))} style={{ width:160 }}/>
        <Sel label="Term"  value={termId}  onChange={setTermId}  options={terms.map(t=>({value:String(t.id),label:t.year_name?`${t.name} · ${t.year_name}`:t.name}))} style={{ width:180 }}/>
        <div style={{ display:"flex", flexDirection:"column", gap:4 }}>
          <label style={{ fontSize:11, fontWeight:700, color:C.textMid, letterSpacing:".4px", textTransform:"uppercase" }}>School opened (all)</label>
          <div style={{ display:"flex", gap:6 }}>
            <input type="number" min="0" value={openedAll} onChange={e=>setOpenedAll(e.target.value)} placeholder="e.g. 120"
              style={{ width:100, padding:"8px 10px", borderRadius:8, border:`1px solid ${C.border}`, fontSize:13, outline:"none", color:C.text, background:C.surface }}/>
            <Btn variant="secondary" size="sm" onClick={applyOpenedToAll}>Apply to all</Btn>
          </div>
        </div>
        <div style={{ marginLeft:"auto" }}>
          <Btn variant="primary" onClick={save} disabled={saving || students.length===0}>{saving?"Saving…":"💾 Save Totals"}</Btn>
        </div>
      </div>
      <div style={{ padding:"10px 14px", borderRadius:9, background:C.accentLight, fontSize:12, color:C.accentDark }}>
        ℹ️ Set the number of times the <strong>school opened</strong> (use “Apply to all” to fill every row), then enter each student's <strong>present</strong> count — the <strong>absent</strong> field fills in automatically (and vice-versa). These appear in the report card's Attendance box (Attendance % = present ÷ school opened).
      </div>
      <Card style={{ padding:0, overflowX:"auto" }}>
        {loading ? (
          <div style={{ padding:"40px", textAlign:"center", fontSize:12, color:C.textMuted }}>Loading…</div>
        ) : students.length===0 ? (
          <div style={{ padding:"40px", textAlign:"center", fontSize:12, color:C.textMuted }}>{classId?"No students in this class.":"Select a class."}</div>
        ) : (
          <table style={{ width:"100%", borderCollapse:"collapse", minWidth:560 }}>
            <thead><tr style={{ background:"#F8FAFC", borderBottom:`1px solid ${C.border}` }}>
              {["Student","Present","Absent","Times School Opened"].map(h=><th key={h} style={{ padding:"10px 14px", textAlign:h==="Student"?"left":"center", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase" }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {students.map(s=>(
                <tr key={s.id} style={{ borderBottom:`1px solid ${C.border}` }}>
                  <td style={{ padding:"8px 14px", fontSize:12, fontWeight:600 }}>{s.name}</td>
                  <td style={{ padding:"8px 10px", width:120 }}>{numInput(s.id,"present","0")}</td>
                  <td style={{ padding:"8px 10px", width:120 }}>{numInput(s.id,"absent","0")}</td>
                  <td style={{ padding:"8px 10px", width:150 }}>{numInput(s.id,"days_opened","0")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
};

// ── Report-card remark settings ─────────────────────────────────────────────────
// Two features, both editable only by an admin or the class's mapped class teacher:
//   1. Score bands per remark type — school-wide OR class-specific (class overrides).
//   2. A custom remark targeting one specific student (overrides everything).
const REMARK_TYPES = [
  { key:"class_teacher", label:"👩‍🏫 Class Teacher's Remark" },
  { key:"head_teacher",  label:"🎓 Head Teacher's Remark" },
];
const ADMIN_ROLES = ["super_admin", "school_admin"];
// Pages a non-admin staff member (teacher) may reach. Everything else — Dashboard,
// Staff, Fees, HR, Settings, Analytics, etc. — is admin-only.
const TEACHER_PAGES = new Set(["students","attendance","grades","timetable","cbt","cbt-create","cbt-take","cbt-results","ai-tools"]);
const TEACHER_HOME = "students";
// An accountant/bursar manages money, not classes: Fees & Finance is their home,
// plus the dashboard, student lookup (fee status) and messaging (fee reminders).
const ACCOUNTANT_PAGES = new Set(["dashboard","fees","students","messaging"]);
const ACCOUNTANT_HOME = "fees";
// Recommended school-wide bands (high→low). Shown as placeholder guidance in the
// school-wide remark inputs and offered via "Load recommended defaults".
const RECOMMENDED_BANDS = {
  class_teacher: [
    { min:"70", max:"100",   remark:"An excellent result. A hardworking and focused student - keep it up!" },
    { min:"60", max:"69.99", remark:"A very good performance. With more effort you will reach the top." },
    { min:"50", max:"59.99", remark:"A good result, but there is room for improvement. Work harder." },
    { min:"40", max:"49.99", remark:"A fair result. You need to be more serious with your studies." },
    { min:"0",  max:"39.99", remark:"A weak result. Please put in much more effort next term." },
  ],
  head_teacher: [
    { min:"70", max:"100",   remark:"Outstanding! A commendable performance. We are proud of you." },
    { min:"60", max:"69.99", remark:"A very good result. Keep up the good work." },
    { min:"50", max:"59.99", remark:"A satisfactory result. Aim higher next term." },
    { min:"40", max:"49.99", remark:"You can do better. More commitment is required." },
    { min:"0",  max:"39.99", remark:"This result is below expectation. Extra support is advised." },
  ],
};

// Wrapper: loads the signed-in user + classes once, derives the permission check,
// then renders the custom-student-remark and score-band sections.
const RemarkSettings = ({ flash }) => {
  const [me,      setMe]      = useState(null);
  const [classes, setClasses] = useState([]);
  const [loaded,  setLoaded]  = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getMe().then(r => r?.data ?? r).catch(() => null),
      getClasses().then(r => arrOf(r)).catch(() => []),
    ]).then(([user, cls]) => {
      if (cancelled) return;
      setMe(user); setClasses(cls); setLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);

  const isAdmin = !!me && ADMIN_ROLES.includes(me.role);
  // classId falsy → school-wide scope (admins only). Otherwise admin or that class's teacher.
  const canManage = (classId) => {
    if (isAdmin) return true;
    if (!classId) return false;
    const c = classes.find(x => String(x.id) === String(classId));
    return !!(c && me && Number(c.form_teacher_id) === Number(me.id));
  };

  if (!loaded) return <Card><div style={{ padding:"40px", textAlign:"center", fontSize:12, color:C.textMuted }}>Loading remark settings…</div></Card>;

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
      {!isAdmin && (
        <div style={{ padding:"10px 14px", borderRadius:9, background:C.amberLight, fontSize:12, color:"#92400E" }}>
          🔒 You can edit remarks only for the class you are assigned to as class teacher. Other scopes are read-only.
        </div>
      )}
      <CustomStudentRemark classes={classes} canManage={canManage} flash={flash}/>
      <RemarkRangesManager  classes={classes} canManage={canManage} flash={flash}/>
    </div>
  );
};

// Feature 1 — custom remark for a specific student (stored as teacher_comments;
// overrides the range-based auto remark on that student's report card).
const CustomStudentRemark = ({ classes, canManage, flash }) => {
  const [classId,  setClassId]  = useState("");
  const [students, setStudents] = useState([]);
  const [studentId,setStudentId]= useState("");
  const [terms,    setTerms]    = useState([]);
  const [termId,   setTermId]   = useState("");
  const [cmap,     setCmap]     = useState({});   // student_id -> {teacher_comment, principal_comment}
  const [teacher,  setTeacher]  = useState("");
  const [head,     setHead]     = useState("");
  const [saving,   setSaving]   = useState(false);

  const allowed = canManage(classId);

  useEffect(() => {
    getTerms().then(r => { const l = arrOf(r); setTerms(l); if (l.length) setTermId(String((l.find(t=>Number(t.is_current)===1)||l[l.length-1]).id)); }).catch(() => {});
  }, []);

  // Roster when class changes.
  useEffect(() => {
    if (!classId) { setStudents([]); setStudentId(""); return; }
    let cancelled = false;
    getStudents({ class_id: classId, per_page: 100 })
      .then(r => { if (!cancelled) { const l = arrOf(r, "students").map(normStudent); setStudents(l); setStudentId(l[0] ? String(l[0].id) : ""); } })
      .catch(() => { if (!cancelled) setStudents([]); });
    return () => { cancelled = true; };
  }, [classId]);

  // Existing comments for the class+term (to pre-fill).
  useEffect(() => {
    if (!classId || !termId) { setCmap({}); return; }
    let cancelled = false;
    getComments({ class_id: classId, term_id: termId })
      .then(r => { if (!cancelled) { const m = {}; arrOf(r).forEach(c => { m[c.student_id] = c; }); setCmap(m); } })
      .catch(() => { if (!cancelled) setCmap({}); });
    return () => { cancelled = true; };
  }, [classId, termId]);

  // Pre-fill the editors when the selected student (or loaded comments) change.
  useEffect(() => {
    const c = cmap[studentId] || {};
    setTeacher(c.teacher_comment || "");
    setHead(c.principal_comment || "");
  }, [studentId, cmap]);

  const save = async () => {
    if (!studentId || !termId) { flash("Select a class, student and term."); return; }
    setSaving(true);
    try {
      await saveComments([{ student_id: Number(studentId), term_id: Number(termId),
                            teacher_comment: teacher.trim() || null, principal_comment: head.trim() || null }]);
      setCmap(m => ({ ...m, [studentId]: { student_id: Number(studentId), teacher_comment: teacher, principal_comment: head } }));
      flash("Custom remark saved for this student.");
    } catch (err) { flash(err?.message || "Save failed."); }
    finally { setSaving(false); }
  };

  const classOpts = [{ value:"", label:"Select class…" }, ...classes.map(c => ({ value:String(c.id), label:c.name }))];
  const studentOpts = [{ value:"", label: students.length ? "Select student…" : "— no students —" },
                       ...students.map(s => ({ value:String(s.id), label:s.name }))];
  const termOpts = terms.map(t => ({ value:String(t.id), label: t.year_name ? `${t.name} · ${t.year_name}` : t.name }));

  return (
    <Card>
      <div style={{ fontSize:13, fontWeight:700, marginBottom:4 }}>✍️ Custom Remark for a Specific Student</div>
      <div style={{ fontSize:11, color:C.textMuted, marginBottom:14 }}>
        A remark set here overrides the range-based auto remark on that student's report card for the selected term.
      </div>
      <div style={{ display:"flex", gap:10, flexWrap:"wrap", marginBottom:14 }}>
        <Sel label="Class"   value={classId}   onChange={setClassId}   options={classOpts}   style={{ width:180 }}/>
        <Sel label="Student" value={studentId} onChange={setStudentId} options={studentOpts} style={{ width:220 }}/>
        <Sel label="Term"    value={termId}    onChange={setTermId}    options={termOpts}    style={{ width:190 }}/>
      </div>
      {classId && !allowed && (
        <div style={{ padding:"9px 12px", borderRadius:8, background:C.amberLight, color:"#92400E", fontSize:12, marginBottom:12 }}>
          🔒 Only an administrator or this class's class teacher can edit remarks for this class.
        </div>
      )}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
        {[["Class Teacher's Remark", teacher, setTeacher],["Head Teacher's Remark", head, setHead]].map(([lbl, val, setter]) => (
          <div key={lbl} style={{ display:"flex", flexDirection:"column", gap:4 }}>
            <label style={{ fontSize:11, fontWeight:700, color:C.textMid, letterSpacing:".4px", textTransform:"uppercase" }}>{lbl}</label>
            <textarea value={val} onChange={e => setter(e.target.value)} disabled={!allowed || !studentId}
              placeholder={studentId ? "Type a custom remark…" : "Select a student first"}
              style={{ padding:"9px 12px", borderRadius:8, border:`1px solid ${C.border}`, fontSize:13, minHeight:80, resize:"vertical", outline:"none", fontFamily:"Sora,sans-serif", lineHeight:1.6, color:C.text, background: (!allowed || !studentId) ? "#F8FAFC" : C.surface }}/>
          </div>
        ))}
      </div>
      <div style={{ display:"flex", justifyContent:"flex-end", marginTop:14 }}>
        <Btn variant="primary" onClick={save} disabled={!allowed || !studentId || saving}>{saving ? "Saving…" : "💾 Save Custom Remark"}</Btn>
      </div>
    </Card>
  );
};

// Feature 2 — score bands, either school-wide or scoped to a specific class.
const RemarkRangesManager = ({ classes, canManage, flash }) => {
  const [scope,   setScope]   = useState("");    // "" = school-wide default; else class id
  const [ranges,  setRanges]  = useState([]);    // [{id?, remark_type, min_score, max_score, remark}]
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(null);
  const [busy,    setBusy]    = useState(false);

  const allowed = canManage(scope);

  const load = () => {
    setLoading(true); setError(null);
    getRemarkRanges(scope ? { class_id: scope } : {})
      .then(res => setRanges(arrOf(res).map(r => ({
        id:r.id, remark_type:r.remark_type,
        min_score:String(r.min_score), max_score:String(r.max_score), remark:r.remark || "",
      }))))
      .catch(err => setError(err?.message || "Failed to load remark ranges."))
      .finally(() => setLoading(false));
  };
  useEffect(load, [scope]);   // eslint-disable-line react-hooks/exhaustive-deps

  const upd = (idx, k, v) => setRanges(p => p.map((r,i) => i===idx ? { ...r, [k]:v } : r));
  const addRow = type => setRanges(p => [...p, { remark_type:type, min_score:"", max_score:"", remark:"" }]);
  // Append the recommended bands for a type as editable (unsaved) rows.
  const addRecommended = type => setRanges(p => [
    ...p,
    ...(RECOMMENDED_BANDS[type] || []).map(b => ({ remark_type:type, min_score:b.min, max_score:b.max, remark:b.remark })),
  ]);

  const save = async (idx) => {
    const r = ranges[idx];
    const min = parseFloat(r.min_score), max = parseFloat(r.max_score);
    if (Number.isNaN(min) || Number.isNaN(max)) { flash("Enter numeric min and max scores."); return; }
    if (max < min) { flash("Max score must be ≥ min score."); return; }
    if (!r.remark.trim()) { flash("Enter the remark text."); return; }
    setBusy(true);
    try {
      const payload = { remark_type:r.remark_type, min_score:min, max_score:max, remark:r.remark.trim() };
      if (r.id) await updateRemarkRange(r.id, payload);
      else      await createRemarkRange({ ...payload, class_id: scope || null });
      flash("Remark range saved.");
      load();
    } catch (err) { flash(err?.message || "Save failed."); }
    finally { setBusy(false); }
  };

  const remove = async (idx) => {
    const r = ranges[idx];
    if (!r.id) { setRanges(p => p.filter((_,i) => i!==idx)); return; }
    setBusy(true);
    try { await deleteRemarkRange(r.id); flash("Remark range deleted."); load(); }
    catch (err) { flash(err?.message || "Delete failed."); }
    finally { setBusy(false); }
  };

  const scopeOpts = [{ value:"", label:"🏫 School-wide default" }, ...classes.map(c => ({ value:String(c.id), label:`📕 ${c.name}` }))];
  const scopeName = scope ? (classes.find(c => String(c.id) === String(scope))?.name || "class") : "school-wide default";

  return (
    <Card>
      <div style={{ display:"flex", gap:10, alignItems:"flex-end", flexWrap:"wrap", marginBottom:12 }}>
        <Sel label="Score-band scope" value={scope} onChange={setScope} options={scopeOpts} style={{ width:240 }}/>
        <div style={{ fontSize:11, color:C.textMuted, paddingBottom:8 }}>
          {scope ? "Class bands override the school-wide default on report cards." : "Applies to every class unless a class has its own bands."}
        </div>
      </div>
      <div style={{ padding:"10px 14px", borderRadius:9, background:C.accentLight, fontSize:12, color:C.accentDark, marginBottom:14 }}>
        ℹ️ Define score bands (by overall %) for the <strong>{scopeName}</strong>. On a report card the matching band is filled automatically; a custom student remark or a teacher's typed comment overrides it.
      </div>
      {!allowed && (
        <div style={{ padding:"9px 12px", borderRadius:8, background:C.amberLight, color:"#92400E", fontSize:12, marginBottom:12 }}>
          🔒 Read-only — only an administrator{scope ? " or this class's class teacher" : ""} can modify these bands.
        </div>
      )}
      {loading ? (
        <div style={{ padding:"30px", textAlign:"center", fontSize:12, color:C.textMuted }}>Loading remark ranges…</div>
      ) : error ? (
        <div style={{ padding:"20px", textAlign:"center" }}><div style={{ fontSize:13, fontWeight:600, color:C.coral, marginBottom:8 }}>{error}</div><Btn size="sm" variant="secondary" onClick={load}>Retry</Btn></div>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
          {REMARK_TYPES.map(({ key, label }) => {
            const rows = ranges.map((r,i) => ({ r, i })).filter(x => x.r.remark_type === key);
            return (
              <div key={key}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10, gap:8, flexWrap:"wrap" }}>
                  <div style={{ fontSize:13, fontWeight:700 }}>{label}</div>
                  {allowed && (
                    <div style={{ display:"flex", gap:6 }}>
                      {!scope && rows.length === 0 && <Btn size="sm" variant="secondary" onClick={() => addRecommended(key)} disabled={busy}>✨ Load recommended</Btn>}
                      <Btn size="sm" variant="secondary" onClick={() => addRow(key)} disabled={busy}>+ Add Range</Btn>
                    </div>
                  )}
                </div>
                <div style={{ display:"flex", flexDirection:"column", gap:9 }}>
                  <div style={{ display:"grid", gridTemplateColumns:`90px 90px 1fr${allowed ? " auto auto" : ""}`, gap:9, fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase", letterSpacing:".4px", padding:"0 2px" }}>
                    <span>Min %</span><span>Max %</span><span>Remark</span>{allowed && <><span/><span/></>}
                  </div>
                  {rows.length === 0 && <div style={{ fontSize:12, color:C.textMuted, padding:"6px 2px" }}>No ranges for this scope yet.{allowed ? (scope ? " Add one to auto-fill this remark." : " Add one, or load the recommended set above.") : ""}</div>}
                  {rows.map(({ r, i }, ri) => {
                    const rec = scope ? null : (RECOMMENDED_BANDS[key] || [])[ri];   // recommended placeholder (school-wide only)
                    return (
                    <div key={r.id ?? `local-${i}`} style={{ display:"grid", gridTemplateColumns:`90px 90px 1fr${allowed ? " auto auto" : ""}`, gap:9, alignItems:"center" }}>
                      <input type="number" value={r.min_score} disabled={!allowed} onChange={e => upd(i,"min_score",e.target.value)} placeholder={rec ? rec.min : "0"}
                        style={{ padding:"7px 9px", borderRadius:7, border:`1px solid ${C.border}`, fontSize:13, outline:"none", textAlign:"center", background: allowed ? C.surface : "#F8FAFC", color:C.text }}/>
                      <input type="number" value={r.max_score} disabled={!allowed} onChange={e => upd(i,"max_score",e.target.value)} placeholder={rec ? rec.max : "100"}
                        style={{ padding:"7px 9px", borderRadius:7, border:`1px solid ${C.border}`, fontSize:13, outline:"none", textAlign:"center", background: allowed ? C.surface : "#F8FAFC", color:C.text }}/>
                      <input value={r.remark} disabled={!allowed} onChange={e => upd(i,"remark",e.target.value)} placeholder={rec ? rec.remark : "Remark shown on the report card…"}
                        style={{ padding:"7px 10px", borderRadius:7, border:`1px solid ${C.border}`, fontSize:13, outline:"none", background: allowed ? C.surface : "#F8FAFC", color:C.text }}/>
                      {allowed && <Btn size="sm" variant="primary" onClick={() => save(i)} disabled={busy}>Save</Btn>}
                      {allowed && <Btn size="sm" variant="ghost" onClick={() => remove(i)} disabled={busy}>🗑</Btn>}
                    </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};

const Grades = () => {
  const [tab,           setTab]           = useState("scores");
  const [caEdit,        setCaEdit]        = useState([]);           // CA Settings editor rows
  const [caMode,        setCaMode]        = useState("separate");   // "separate" | "cumulative"
  const [caSaving,      setCaSaving]      = useState(false);
  const [showCAConfig,  setShowCAConfig]  = useState(false);
  const [caClassId,     setCaClassId]     = useState("");      // CA editor scope: "" = school default
  const [caInherited,   setCaInherited]   = useState(false);   // selected class has no override yet
  const [toast,         setToast]         = useState("");
  const [saving,        setSaving]        = useState(false);
  const [resetting,     setResetting]     = useState(false);

  // ── Reference data ──
  const [studentList,   setStudentList]   = useState([]);   // all students (report-card / cumulative pickers)
  const [termList,      setTermList]      = useState([]);
  const [classList,     setClassList]     = useState([]);
  const [subjectList,   setSubjectList]   = useState([]);

  // ── Data-entry selectors (scores / behaviour / comments) ──
  const [entClass,      setEntClass]      = useState("");
  const [entSubject,    setEntSubject]    = useState("");
  const [entTerm,       setEntTerm]       = useState("");
  const [classStudents, setClassStudents] = useState([]);
  const [caRows,        setCaRows]        = useState([]);    // CA components from backend
  const [scores,        setScores]        = useState({});    // `${studentId}:${caTypeId}` -> score
  const [psycho,        setPsycho]        = useState({});    // `${studentId}:${trait}` -> rating
  const [affective,     setAffective]     = useState({});    // `${studentId}:${trait}` -> rating
  const [comments,      setComments]      = useState({});    // studentId -> { teacher, principal }
  const [entLoading,    setEntLoading]    = useState(false);

  // ── Autosave ──  Teachers kept losing a screenful of scores by navigating away
  // before clicking Save. Entries now persist to the server a few seconds after
  // typing stops, on switching class/subject/term or tab, and on leaving the page.
  const [autoState, setAutoState] = useState("idle");   // idle | dirty | saving | saved | error
  const [savedAt,   setSavedAt]   = useState(null);      // time of the last successful save
  const dirtyRef    = useRef(false);                     // unsaved user edits? (for guards/unmount)
  const autoTimer   = useRef(null);                      // pending debounce timer
  const liveRef     = useRef({});                        // latest state, for the unmount flush
  const markDirty   = () => { dirtyRef.current = true; setAutoState("dirty"); };

  // ── Report-card / cumulative ──
  const [rcStudent,     setRcStudent]     = useState("");   // cumulative tab still picks a student
  const [rcTerm,        setRcTerm]        = useState("");
  const [rcError,       setRcError]       = useState(null);
  // Report-card tab: pick a class → roster table → print single / bulk.
  const [rcClassId,     setRcClassId]     = useState("");
  const [rcRoster,      setRcRoster]      = useState([]);
  const [rcRosterLoading,setRcRosterLoading] = useState(false);
  const [rcSelected,    setRcSelected]    = useState(() => new Set());
  const [sheets,        setSheets]        = useState([]);   // report data queued for printing
  const [rcBusy,        setRcBusy]        = useState(false);
  const [pendingPrint,  setPendingPrint]  = useState(false);
  const [printName,     setPrintName]     = useState("");   // suggested PDF filename for the queued print
  const [cumTermIds,    setCumTermIds]    = useState([]);
  const [cum,           setCum]           = useState(null);
  const [cumLoading,    setCumLoading]    = useState(false);

  const flash = msg => { setToast(msg); setTimeout(() => setToast(""), 2800); };

  const [myAssign, setMyAssign] = useState(null);   // teacher scope (null until loaded)
  const notAdmin = !!myAssign && !myAssign.is_admin;
  const allowedClassIds = notAdmin ? new Set((myAssign.class_ids||[]).map(Number)) : null;
  const classOptsScoped = (allowedClassIds ? classList.filter(c=>allowedClassIds.has(Number(c.id))) : classList).map(c=>({value:String(c.id),label:c.name}));
  const subjOptsFor = cid => {
    if (!notAdmin) return subjectList.map(s=>({value:String(s.id),label:s.name}));
    const ids = new Set((myAssign.teaching||[]).filter(t=>String(t.class_id)===String(cid)).map(t=>Number(t.subject_id)));
    return subjectList.filter(s=>ids.has(Number(s.id))).map(s=>({value:String(s.id),label:s.name}));
  };

  // Load reference data once.
  useEffect(() => {
    let cancelled = false;
    getMyAssignments().then(res => { if (!cancelled) setMyAssign(res?.data ?? res ?? null); }).catch(() => {});
    getStudents({ per_page: 100 }).then(res => {
      if (cancelled) return;
      const norm = arrOf(res, "students").map(normStudent);
      setStudentList(norm);
      if (norm[0]) setRcStudent(String(norm[0].id));
    }).catch(() => {});
    getTerms().then(res => {
      if (cancelled) return;
      const list = arrOf(res);
      setTermList(list);
      if (list.length) { const def = String((list.find(t=>Number(t.is_current)===1) || list[list.length - 1]).id); setRcTerm(def); setEntTerm(def); }
      setCumTermIds(list.map(t => t.id));
    }).catch(() => {});
    getClasses().then(res => { if (!cancelled) { const l = arrOf(res); setClassList(l); if (l[0]) setEntClass(String(l[0].id)); } }).catch(() => {});
    getSubjects().then(res => { if (!cancelled) { const l = arrOf(res); setSubjectList(l); if (l[0]) setEntSubject(String(l[0].id)); } }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Score-entry C.A. columns follow the selected class (its own set, else the
  // school default), so a class with custom components shows its own columns.
  useEffect(() => {
    let cancelled = false;
    getCaTypes(entClass || undefined).then(res => { if (!cancelled) setCaRows(arrOf(res)); }).catch(() => { if (!cancelled) setCaRows([]); });
    return () => { cancelled = true; };
  }, [entClass]);

  // Keep a teacher's class/subject selection within what they're assigned to.
  useEffect(() => {
    if (!notAdmin) return;
    const allowed = classOptsScoped.map(o => o.value);
    if (allowed.length && !allowed.includes(String(entClass))) setEntClass(allowed[0]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myAssign, classList]);
  useEffect(() => {
    if (!notAdmin) return;
    const subs = subjOptsFor(entClass).map(o => o.value);
    if (!subs.includes(String(entSubject))) setEntSubject(subs[0] || "");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myAssign, subjectList, entClass]);

  // Class roster when the class changes.
  useEffect(() => {
    if (!entClass) return;
    let cancelled = false;
    setEntLoading(true);
    getStudents({ class_id: entClass, per_page: 100 })
      .then(res => { if (!cancelled) setClassStudents(arrOf(res, "students").map(normStudent)); })
      .catch(() => { if (!cancelled) setClassStudents([]); })
      .finally(() => { if (!cancelled) setEntLoading(false); });
    return () => { cancelled = true; };
  }, [entClass]);

  // Behaviour + comments depend on class + term.
  useEffect(() => {
    if (!entClass || !entTerm) return;
    let cancelled = false;
    getBehaviour({ class_id: entClass, term_id: entTerm }).then(res => {
      if (cancelled) return;
      const ps = {}, af = {};
      arrOf(res).forEach(r => { (r.domain === "affective" ? af : ps)[`${r.student_id}:${r.trait}`] = r.rating || ""; });
      setPsycho(ps); setAffective(af);
    }).catch(() => {});
    getComments({ class_id: entClass, term_id: entTerm }).then(res => {
      if (cancelled) return;
      const cm = {};
      arrOf(res).forEach(r => { cm[r.student_id] = { teacher: r.teacher_comment || "", principal: r.principal_comment || "" }; });
      setComments(cm);
    }).catch(() => {});
    if (!cancelled) { dirtyRef.current = false; setAutoState("idle"); }
    return () => { cancelled = true; };
  }, [entClass, entTerm]);

  // Scores depend on class + subject + term.
  useEffect(() => {
    if (!entClass || !entSubject || !entTerm) return;
    let cancelled = false;
    getGrades({ class_id: entClass, subject_id: entSubject, term_id: entTerm }).then(res => {
      if (cancelled) return;
      const sc = {};
      arrOf(res).forEach(r => { sc[`${r.student_id}:${r.ca_type_id}`] = r.score; });
      setScores(sc);
      dirtyRef.current = false; setAutoState("idle");
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [entClass, entSubject, entTerm]);

  // Report-card tab: load the roster of the selected class.
  useEffect(() => {
    if (tab !== "reportcard" || !rcClassId) return;
    let cancelled = false;
    setRcRosterLoading(true); setRcError(null); setRcSelected(new Set());
    getStudents({ class_id: rcClassId, per_page: 200 })
      .then(res => { if (!cancelled) setRcRoster(arrOf(res, "students").map(normStudent)); })
      .catch(() => { if (!cancelled) setRcRoster([]); })
      .finally(() => { if (!cancelled) setRcRosterLoading(false); });
    return () => { cancelled = true; };
  }, [tab, rcClassId]);

  // Print once the queued sheets have rendered into the DOM.
  useEffect(() => {
    if (pendingPrint && sheets.length) { printSheet(printName); setPendingPrint(false); }
  }, [pendingPrint, sheets, printName]);

  // Fetch the cumulative report when student/terms change.
  useEffect(() => {
    if (tab !== "cumulative" || !rcStudent || cumTermIds.length === 0) return;
    let cancelled = false;
    setCumLoading(true);
    getCumulative(rcStudent, cumTermIds.join(","))
      .then(res => { if (!cancelled) setCum(res?.data ?? null); })
      .catch(() => { if (!cancelled) setCum(null); })
      .finally(() => { if (!cancelled) setCumLoading(false); });
    return () => { cancelled = true; };
  }, [tab, rcStudent, cumTermIds]);

  const caTotalMax = caRows.reduce((a, c) => a + Number(c.max_score || 0), 0) || 100;
  const rowTotal   = sid => caRows.reduce((a, c) => a + (Number(scores[`${sid}:${c.id}`]) || 0), 0);

  // ── CA Settings editor ──
  // Score columns use the class currently selected for data entry.
  const reloadCaRows = () => getCaTypes(entClass || undefined).then(res => setCaRows(arrOf(res))).catch(() => {});
  // Load the editor for one scope ("" = school default, or a class id).
  const loadCaEditor = (classId) => {
    getCaTypesAll(classId || undefined).then(res => {
      const raw  = arrOf(res);
      const rows = raw.map(r => ({
        id: r.id, label: r.label, max_score: Number(r.max_score) || 0,
        is_enabled: r.is_enabled == null ? true : !!Number(r.is_enabled),
        is_exam: !!Number(r.is_exam),
      }));
      // A class is "inheriting" when it has no override of its own — the editor then
      // shows the default rows (class_id null) as a starting template; saving creates
      // the class's own set.
      setCaInherited(!!classId && (raw.length === 0 || raw.every(r => r.class_id == null)));
      let list = rows.length ? rows : [
        { label: "1st C.A.", max_score: 20, is_enabled: true, is_exam: false },
        { label: "2nd C.A.", max_score: 20, is_enabled: true, is_exam: false },
        { label: "Exam", max_score: 60, is_enabled: true, is_exam: true },
      ];
      if (!list.some(r => r.is_exam)) list = [...list, { label: "Exam", max_score: 60, is_enabled: true, is_exam: true }];
      const caCount = list.filter(r => !r.is_exam).length;
      setCaMode(caCount <= 1 ? "cumulative" : "separate");
      setCaEdit(list);
    }).catch(() => {});
  };
  const openCAConfig  = () => { setCaClassId(""); setCaInherited(false); loadCaEditor(""); setShowCAConfig(true); };
  const switchCaScope = (classId) => { setCaClassId(classId); loadCaEditor(classId); };
  const caComps  = caEdit.filter(c => !c.is_exam);
  const examComp = caEdit.find(c => c.is_exam);
  const caEditTotal = caEdit.filter(c => c.is_enabled).reduce((a, c) => a + (Number(c.max_score) || 0), 0);
  const setCaField = (idx, key, val) => setCaEdit(p => p.map((x, j) => j === idx ? { ...x, [key]: val } : x));
  const addCaComp = () => setCaEdit(p => {
    const examIdx = p.findIndex(c => c.is_exam);
    const nc = { label: `C.A. ${p.filter(c => !c.is_exam).length + 1}`, max_score: 10, is_enabled: true, is_exam: false };
    if (examIdx < 0) return [...p, nc];
    return [...p.slice(0, examIdx), nc, ...p.slice(examIdx)];   // keep exam last
  });
  const removeCaComp = (idx) => setCaEdit(p => p.filter((_, j) => j !== idx));
  const switchCaMode = (mode) => {
    setCaMode(mode);
    setCaEdit(p => {
      const exam = p.find(c => c.is_exam) || { label: "Exam", max_score: 60, is_enabled: true, is_exam: true };
      const cas  = p.filter(c => !c.is_exam);
      if (mode === "cumulative") {
        const merged = { id: cas[0]?.id, label: "Continuous Assessment",
          max_score: cas.reduce((a, c) => a + (Number(c.max_score) || 0), 0) || 40, is_enabled: true, is_exam: false };
        return [merged, exam];
      }
      // separate: if only one CA, offer two starter components
      const base = cas.length > 1 ? cas : [
        { id: cas[0]?.id, label: "1st C.A.", max_score: 20, is_enabled: true, is_exam: false },
        { label: "2nd C.A.", max_score: 20, is_enabled: true, is_exam: false },
      ];
      return [...base, exam];
    });
  };
  const saveCAConfig = async () => {
    const clean = caEdit.map(c => ({ ...c, label: (c.label || "").trim() })).filter(c => c.label);
    if (!clean.some(c => c.is_exam)) { flash("Mark one component as the Exam."); return; }
    setCaSaving(true);
    try {
      await saveCaTypes(clean.map(c => ({ id: c.id, label: c.label, max_score: c.max_score, is_enabled: c.is_enabled ? 1 : 0, is_exam: c.is_exam ? 1 : 0 })), caClassId || null);
      await reloadCaRows();
      flash(caClassId ? "Class C.A. settings saved." : "Default C.A. settings saved.");
      setShowCAConfig(false);
    } catch (e) { flash(e?.message || e?.data?.message || "Could not save CA settings."); }
    finally { setCaSaving(false); }
  };
  // Remove a class's override so it inherits the school default again.
  const resetCaToDefault = async () => {
    if (!caClassId) return;
    setCaSaving(true);
    try {
      await saveCaTypes([], caClassId);
      await reloadCaRows();
      flash("This class now uses the default C.A. settings.");
      loadCaEditor(caClassId);
    } catch (e) { flash(e?.message || e?.data?.message || "Could not reset."); }
    finally { setCaSaving(false); }
  };

  // ── Report-card roster selection + printing ──
  const rcAllSelected = rcRoster.length > 0 && rcRoster.every(s => rcSelected.has(s.id));
  const toggleAllRc = () => setRcSelected(rcAllSelected ? new Set() : new Set(rcRoster.map(s => s.id)));
  const toggleOneRc = id => setRcSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

  // Fetch report data for the given student ids, then trigger printing.
  const gatherAndPrint = async (ids) => {
    if (!rcTerm)  { setRcError("Please select a term first."); return; }
    if (!ids.length) return;
    setRcBusy(true); setRcError(null);
    try {
      const out = [];
      for (const id of ids) {
        const res = await getReportCard(id, rcTerm);
        if (res?.data) out.push(res.data);
      }
      if (!out.length) { setRcError("No report data found for the selected student(s)."); return; }
      // A single report card saves as the student's full name; a bulk print uses
      // a class/term label (one PDF can't carry per-student filenames).
      const termName = out[0]?.term?.name || "";
      setPrintName(out.length === 1
        ? (out[0]?.student?.name || "Report Card")
        : `Report Cards${out[0]?.student?.class_name ? " - " + out[0].student.class_name : ""}${termName ? " - " + termName : ""}`);
      setSheets(out);
      setPendingPrint(true);
    } catch (e) {
      setRcError(e?.message || "Failed to load report card(s).");
    } finally { setRcBusy(false); }
  };
  // Email the selected (or one) student's report sheet to the guardian email on file.
  const emailSheets = async (ids) => {
    if (!rcTerm)  { setRcError("Please select a term first."); return; }
    if (!ids.length) return;
    if (!window.confirm(`Email report sheet(s) to the parents/guardians of ${ids.length} student(s)?`)) return;
    setRcBusy(true); setRcError(null);
    try {
      const res = await emailReportCards(Number(rcTerm), ids);
      const d = res?.data ?? res;
      const skipped = (d?.results || []).filter(r => r.status !== "sent");
      flash(`Sent ${d?.sent ?? 0} of ${d?.total ?? ids.length} report sheet(s).`);
      if (skipped.length) setRcError("Not sent: " + skipped.map(r => `${r.name || "#" + r.student_id} (${r.reason})`).join("; "));
    } catch (e) {
      setRcError(e?.message || e?.data?.message || "Failed to send emails.");
    } finally { setRcBusy(false); }
  };
  const emailOneSheet = id => emailSheets([id]);
  const emailSelectedSheets = () => emailSheets(rcRoster.filter(s => rcSelected.has(s.id)).map(s => s.id));
  const printOneSheet = id => gatherAndPrint([id]);
  const printSelectedSheets = () => gatherAndPrint(rcRoster.filter(s => rcSelected.has(s.id)).map(s => s.id));

  // ── Save handlers ──
  // Pure payload builders (take an explicit snapshot) so autosave, the manual
  // Save button and the unmount flush all serialise the same way.
  const buildGrades = (students, rows, sc, subjId, termId) => {
    const out = [];
    students.forEach(s => rows.forEach(c => {
      const v = sc[`${s.id}:${c.id}`];
      if (v !== "" && v != null) out.push({ student_id: s.id, subject_id: Number(subjId), term_id: Number(termId), ca_type_id: c.id, score: Number(v) });
    }));
    return out;
  };
  const buildComments = (students, cm, termId) => students
    .filter(s => cm[s.id] && (cm[s.id].teacher || cm[s.id].principal))
    .map(s => ({ student_id: s.id, term_id: Number(termId), teacher_comment: cm[s.id].teacher, principal_comment: cm[s.id].principal }));
  const buildTraits = (students, map, domain, termId) => {
    const traits = domain === "affective" ? AFFECTIVE : PSYCHOMOTOR;
    const out = [];
    students.forEach(s => traits.forEach(t => {
      const key = `${s.id}:${t}`;
      if (map[key] !== undefined) out.push({ student_id: s.id, term_id: Number(termId), trait: t, rating: map[key], domain });
    }));
    return out;
  };

  const saveScores = async (silent = false) => {
    const grades = buildGrades(classStudents, caRows, scores, entSubject, entTerm);
    await submitGrades(grades);
    const cm = buildComments(classStudents, comments, entTerm);
    if (cm.length) await saveComments(cm);
    if (!silent) flash(`Saved ${grades.length} score(s)${cm.length ? ` & ${cm.length} comment(s)` : ""}.`);
  };
  const saveTraits = async (domain, silent = false) => {
    const records = buildTraits(classStudents, domain === "affective" ? affective : psycho, domain, entTerm);
    await saveBehaviour(records);
    if (!silent) flash(`Saved ${records.length} ${domain} record(s).`);
  };
  const saveActiveTab = (silent) =>
    tab === "scores"      ? saveScores(silent)
  : tab === "psychomotor" ? saveTraits("psychomotor", silent)
  : tab === "affective"   ? saveTraits("affective", silent)
  : Promise.resolve();

  // Enough context selected for the active tab's save to be meaningful?
  const canSaveActive = () =>
    !!entClass && !!entTerm && (tab !== "scores" || !!entSubject) &&
    (tab === "scores" || tab === "psychomotor" || tab === "affective");

  // Background autosave: fire the active tab's save, tracking status. Builds its
  // payload synchronously (inside saveActiveTab) before the first await, so it is
  // safe to call right before changing the selection.
  const runAutoSave = () => {
    if (autoTimer.current) { clearTimeout(autoTimer.current); autoTimer.current = null; }
    if (!dirtyRef.current || !canSaveActive()) return;
    dirtyRef.current = false;                 // edits during the save re-set this
    setAutoState("saving");
    saveActiveTab(true)
      .then(() => { setSavedAt(new Date()); setAutoState(dirtyRef.current ? "dirty" : "saved"); })
      .catch(() => { dirtyRef.current = true; setAutoState("error"); });
  };

  const handleSave = async () => {
    if (autoTimer.current) { clearTimeout(autoTimer.current); autoTimer.current = null; }
    dirtyRef.current = false;
    setSaving(true);
    try {
      await saveActiveTab(false);
      setSavedAt(new Date());
      setAutoState(dirtyRef.current ? "dirty" : "saved");
    } catch (e) { dirtyRef.current = true; setAutoState("error"); flash("Save failed: " + (e?.message || "error")); }
    finally { setSaving(false); }
  };

  // Persist any pending edits immediately, then run `after` (change of class/
  // subject/term/tab). Used to guard every selector so switching never drops work.
  const flushThen = after => { runAutoSave(); after(); };
  const pickClass   = v => flushThen(() => setEntClass(v));
  const pickSubject = v => flushThen(() => setEntSubject(v));
  const pickTerm    = v => flushThen(() => setEntTerm(v));
  const pickTab     = v => flushThen(() => setTab(v));

  // Debounced autosave: ~2.5s after the last edit on an entry tab. Re-created each
  // render, so the timer always fires with the latest values.
  useEffect(() => {
    if (autoState !== "dirty") return;
    if (autoTimer.current) clearTimeout(autoTimer.current);
    autoTimer.current = setTimeout(runAutoSave, 2500);
    return () => { if (autoTimer.current) { clearTimeout(autoTimer.current); autoTimer.current = null; } };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoState, scores, comments, psycho, affective]);

  // Keep a live snapshot for the unmount flush, and warn before a browser close/
  // reload while edits are still pending.
  liveRef.current = { tab, classStudents, caRows, entClass, entSubject, entTerm, scores, comments, psycho, affective };
  useEffect(() => {
    const onBeforeUnload = e => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (!dirtyRef.current) return;                 // leaving the Grades screen with unsaved edits
      const L = liveRef.current;
      try {
        if (L.tab === "scores" && L.entClass && L.entSubject && L.entTerm) {
          submitGrades(buildGrades(L.classStudents, L.caRows, L.scores, L.entSubject, L.entTerm));
          const cm = buildComments(L.classStudents, L.comments, L.entTerm);
          if (cm.length) saveComments(cm);
        } else if ((L.tab === "psychomotor" || L.tab === "affective") && L.entClass && L.entTerm) {
          saveBehaviour(buildTraits(L.classStudents, L.tab === "affective" ? L.affective : L.psycho, L.tab, L.entTerm));
        }
      } catch { /* best-effort */ }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Admin-only: clear every score for the selected class + subject + term, so the
  // subject drops off that class's report cards and broadsheet.
  const handleResetScores = async () => {
    if (!entClass || !entSubject || !entTerm) { flash("Select a class, subject and term first."); return; }
    const subjName = (subjectList.find(s => String(s.id) === String(entSubject))?.name) || "this subject";
    const className = (classList.find(c => String(c.id) === String(entClass))?.name) || "this class";
    if (!window.confirm(`Reset ALL scores for ${subjName} in ${className} (this term)?\n\nThis permanently deletes every CA and exam score entered for this subject in this class, and removes the subject from the class's report cards and broadsheet. This cannot be undone.`)) return;
    setResetting(true);
    try {
      const res = await resetScores(Number(entClass), Number(entSubject), Number(entTerm));
      setScores({});
      dirtyRef.current = false; setAutoState("idle");
      flash(`Reset done — ${res?.data?.deleted ?? res?.deleted ?? 0} record(s) cleared.`);
    } catch (e) { flash(e?.message || e?.error || "Reset failed."); }
    finally { setResetting(false); }
  };
  const isEntryTab = tab === "scores" || tab === "psychomotor" || tab === "affective";

  // Autosave status chip shown next to the Save button on entry tabs.
  const saveStatus = (() => {
    const st = saving ? "saving" : autoState;
    if (st === "dirty")  return { t:"● Unsaved…",  c:C.amber };
    if (st === "saving") return { t:"Saving…",      c:C.textMid };
    if (st === "error")  return { t:"⚠ Not saved — will retry", c:C.coral };
    if (st === "saved")  return { t:`✓ Saved${savedAt ? " " + savedAt.toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" }) : ""}`, c:C.accentDark };
    return { t:"Autosave on", c:C.textMuted };
  })();

  return (
    <div className="fi">
      <div className="no-print" style={{ display:"flex", gap:10, alignItems:"center", marginBottom:16, flexWrap:"wrap" }}>
        <Tabs tabs={[{id:"scores",label:"📊 Scores"},{id:"psychomotor",label:"🏃 Psychomotor"},{id:"affective",label:"💙 Affective"},{id:"attendance",label:"🗓 Attendance"},{id:"broadsheet",label:"📋 Broadsheet"},{id:"cumulative",label:"📈 Cumulative"},{id:"reportcard",label:"🖨 Report Card"},{id:"remarks",label:"⚙️ Remark Settings"}]} active={tab} onChange={pickTab}/>
        <div style={{ marginLeft:"auto", display:"flex", gap:8, alignItems:"center" }}>
          {isEntryTab && <span title="Your entries save automatically a few seconds after you stop typing, and when you switch class, subject, term or tab." style={{ fontSize:11, fontWeight:600, color:saveStatus.c, whiteSpace:"nowrap" }}>{saveStatus.t}</span>}
          {tab==="scores" && <Btn variant="secondary" size="sm" onClick={openCAConfig}>⚙️ CA Settings</Btn>}
          {tab==="scores" && !notAdmin && <Btn variant="danger" size="sm" onClick={handleResetScores} disabled={resetting || !entClass || !entSubject || !entTerm}>{resetting ? "Resetting…" : "🗑 Reset Scores"}</Btn>}
          {isEntryTab && <Btn variant="primary" size="sm" onClick={handleSave} disabled={saving}>{saving ? "Saving…" : "💾 Save now"}</Btn>}
        </div>
      </div>

      {/* ── SCORES ── */}
      {tab==="scores" && (
        <div>
          <div style={{ display:"flex", gap:10, marginBottom:14, flexWrap:"wrap" }}>
            <Sel label="Class"   value={entClass}   onChange={pickClass}   options={classOptsScoped}   style={{ width:160 }}/>
            <Sel label="Subject" value={entSubject} onChange={pickSubject} options={subjOptsFor(entClass)} style={{ width:200 }}/>
            <Sel label="Term"    value={entTerm}    onChange={pickTerm}    options={termList.map(t=>({value:String(t.id),label:t.year_name?`${t.name} · ${t.year_name}`:t.name}))} style={{ width:170 }}/>
          </div>
          <Card style={{ padding:0, overflow:"auto", maxHeight:"72vh" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", minWidth:680 }}>
              <thead>
                <tr style={{ borderBottom:`1px solid ${C.border}` }}>
                  <th style={{ padding:"10px 14px", textAlign:"left", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase", position:"sticky", top:0, left:0, zIndex:3, background:"#F1F5F9" }}>Student</th>
                  {caRows.map(c => (
                    <th key={c.id} style={{ padding:"10px 9px", textAlign:"center", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase", position:"sticky", top:0, zIndex:2, background:"#F1F5F9" }}>
                      {c.label}<br/><span style={{ fontWeight:400, fontSize:9 }}>/{c.max_score}</span>
                    </th>
                  ))}
                  <th style={{ padding:"10px 9px", textAlign:"center", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase", position:"sticky", top:0, zIndex:2, background:"#F1F5F9" }}>Total<br/><span style={{ fontWeight:400, fontSize:9 }}>/{caTotalMax}</span></th>
                  <th style={{ padding:"10px 9px", textAlign:"center", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase", position:"sticky", top:0, zIndex:2, background:"#F1F5F9" }}>Grade</th>
                </tr>
              </thead>
              <tbody>
                {entLoading ? (
                  <tr><td colSpan={caRows.length+3} style={{ padding:"22px", textAlign:"center", fontSize:12, color:C.textMuted }}>Loading…</td></tr>
                ) : classStudents.length === 0 ? (
                  <tr><td colSpan={caRows.length+3} style={{ padding:"22px", textAlign:"center", fontSize:12, color:C.textMuted }}>No students in this class.</td></tr>
                ) : classStudents.map(s => {
                  const total = rowTotal(s.id);
                  const g = gradeLabel(total);
                  return (
                    <tr key={s.id} style={{ borderBottom:`1px solid ${C.border}` }} onMouseEnter={e=>e.currentTarget.style.background="#F8FAFC"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                      <td style={{ padding:"9px 14px" }}><div style={{ display:"flex", alignItems:"center", gap:8 }}><Avatar initials={s.avatar} size={24} color={C.accent}/><span style={{ fontSize:12, fontWeight:600 }}>{s.name}</span></div></td>
                      {caRows.map(c => (
                        <td key={c.id} style={{ padding:"7px 7px", textAlign:"center" }}>
                          <input type="number" min={0} max={c.max_score} value={scores[`${s.id}:${c.id}`] ?? ""}
                            onChange={e => { markDirty(); setScores(p => ({ ...p, [`${s.id}:${c.id}`]: e.target.value })); }}
                            style={{ width:46, padding:"4px 4px", textAlign:"center", borderRadius:6, border:`1px solid ${C.border}`, fontSize:12, fontWeight:600, outline:"none" }}
                            onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>e.target.style.borderColor=C.border}/>
                        </td>
                      ))}
                      <td style={{ padding:"9px 9px", textAlign:"center", fontSize:13, fontWeight:700, color:total>=60?C.accentDark:total>=40?C.amber:C.coral }}>{total}</td>
                      <td style={{ padding:"9px 9px", textAlign:"center" }}><Badge color={gradeColor(g)} size="sm">{g}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          {/* Teacher & Principal Comments */}
          {classStudents.length > 0 && (
          <Card style={{ marginTop:14 }}>
            <div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>💬 Class Teacher & Principal Comments</div>
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {classStudents.map(s => (
                <div key={s.id} style={{ padding:"12px 14px", borderRadius:10, border:`1px solid ${C.border}`, background:"#F8FAFC" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:10 }}>
                    <Avatar initials={s.avatar} size={22} color={C.accent}/>
                    <span style={{ fontSize:12, fontWeight:700 }}>{s.name}</span>
                  </div>
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                    {[["Class Teacher's Comment","teacher","e.g. A brilliant student who needs to improve time management…"],["Principal / Head Teacher's Comment","principal","e.g. Keep up the excellent work. We expect great results next term…"]].map(([lbl,key,ph]) => (
                      <div key={key}>
                        <label style={{ fontSize:10, fontWeight:700, color:C.textMid, textTransform:"uppercase", letterSpacing:".4px", display:"block", marginBottom:4 }}>{lbl}</label>
                        <textarea value={comments[s.id]?.[key] || ""} onChange={e => { markDirty(); setComments(p => ({ ...p, [s.id]: { ...(p[s.id]||{}), [key]: e.target.value } })); }}
                          placeholder={ph}
                          style={{ width:"100%", padding:"7px 10px", borderRadius:8, border:`1px solid ${C.border}`, fontSize:12, resize:"none", outline:"none", minHeight:58, fontFamily:"Sora,sans-serif", lineHeight:1.6 }}
                          onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>e.target.style.borderColor=C.border}/>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
          )}
        </div>
      )}

      {/* ── PSYCHOMOTOR ── */}
      {tab==="psychomotor" && (
        <div>
          <div style={{ display:"flex", gap:10, marginBottom:14, flexWrap:"wrap" }}>
            <Sel label="Class" value={entClass} onChange={pickClass} options={classOptsScoped} style={{ width:160 }}/>
            <Sel label="Term"  value={entTerm}  onChange={pickTerm}  options={termList.map(t=>({value:String(t.id),label:t.year_name?`${t.name} · ${t.year_name}`:t.name}))} style={{ width:170 }}/>
          </div>
          <Card style={{ padding:0, overflow:"auto", maxHeight:"72vh" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", minWidth:820 }}>
              <thead>
                <tr style={{ borderBottom:`1px solid ${C.border}` }}>
                  <th style={{ padding:"10px 14px", textAlign:"left", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase", minWidth:160, position:"sticky", top:0, left:0, zIndex:3, background:"#F1F5F9" }}>Student</th>
                  {PSYCHOMOTOR.map(t => <th key={t} style={{ padding:"10px 8px", textAlign:"center", fontSize:9, fontWeight:700, color:C.textMuted, textTransform:"uppercase", maxWidth:88, position:"sticky", top:0, zIndex:2, background:"#F1F5F9" }}>{t}</th>)}
                </tr>
              </thead>
              <tbody>
                {classStudents.length === 0 ? (
                  <tr><td colSpan={PSYCHOMOTOR.length+1} style={{ padding:"22px", textAlign:"center", fontSize:12, color:C.textMuted }}>{entLoading ? "Loading…" : "No students in this class."}</td></tr>
                ) : classStudents.map(s => (
                  <tr key={s.id} style={{ borderBottom:`1px solid ${C.border}` }} onMouseEnter={e=>e.currentTarget.style.background="#F8FAFC"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                    <td style={{ padding:"8px 14px" }}><div style={{ display:"flex", alignItems:"center", gap:7 }}><Avatar initials={s.avatar} size={22} color={C.accent}/><span style={{ fontSize:12, fontWeight:600 }}>{s.name}</span></div></td>
                    {PSYCHOMOTOR.map(t => (
                      <td key={t} style={{ padding:"6px 6px", textAlign:"center" }}>
                        <TraitSel value={psycho[`${s.id}:${t}`]} onChange={v => { markDirty(); setPsycho(p => ({ ...p, [`${s.id}:${t}`]: v })); }}/>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {/* ── AFFECTIVE ── */}
      {tab==="affective" && (
        <div>
          <div style={{ display:"flex", gap:10, marginBottom:14, flexWrap:"wrap" }}>
            <Sel label="Class" value={entClass} onChange={pickClass} options={classOptsScoped} style={{ width:160 }}/>
            <Sel label="Term"  value={entTerm}  onChange={pickTerm}  options={termList.map(t=>({value:String(t.id),label:t.year_name?`${t.name} · ${t.year_name}`:t.name}))} style={{ width:170 }}/>
          </div>
          <Card style={{ padding:0, overflow:"auto", maxHeight:"72vh" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", minWidth:760 }}>
              <thead>
                <tr style={{ borderBottom:`1px solid ${C.border}` }}>
                  <th style={{ padding:"10px 14px", textAlign:"left", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase", minWidth:160, position:"sticky", top:0, left:0, zIndex:3, background:"#F1F5F9" }}>Student</th>
                  {AFFECTIVE.map(t => <th key={t} style={{ padding:"10px 8px", textAlign:"center", fontSize:9, fontWeight:700, color:C.textMuted, textTransform:"uppercase", maxWidth:90, position:"sticky", top:0, zIndex:2, background:"#F1F5F9" }}>{t}</th>)}
                </tr>
              </thead>
              <tbody>
                {classStudents.length === 0 ? (
                  <tr><td colSpan={AFFECTIVE.length+1} style={{ padding:"22px", textAlign:"center", fontSize:12, color:C.textMuted }}>{entLoading ? "Loading…" : "No students in this class."}</td></tr>
                ) : classStudents.map(s => (
                  <tr key={s.id} style={{ borderBottom:`1px solid ${C.border}` }} onMouseEnter={e=>e.currentTarget.style.background="#F8FAFC"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                    <td style={{ padding:"8px 14px" }}><div style={{ display:"flex", alignItems:"center", gap:7 }}><Avatar initials={s.avatar} size={22} color={C.accent}/><span style={{ fontSize:12, fontWeight:600 }}>{s.name}</span></div></td>
                    {AFFECTIVE.map(t => (
                      <td key={t} style={{ padding:"6px 6px", textAlign:"center" }}>
                        <TraitSel value={affective[`${s.id}:${t}`]} onChange={v => { markDirty(); setAffective(p => ({ ...p, [`${s.id}:${t}`]: v })); }}/>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {/* ── CUMULATIVE ── */}
      {tab==="cumulative" && (
        <div>
          <div className="no-print" style={{ display:"flex", gap:10, marginBottom:14, alignItems:"flex-end", flexWrap:"wrap" }}>
            <Sel label="Student" value={rcStudent} onChange={setRcStudent} options={studentList.map(s=>({value:String(s.id),label:s.name}))} style={{ width:220 }}/>
            <Btn variant="secondary" size="sm" onClick={printSheet}>🖨 Print / Save PDF</Btn>
          </div>
          <Card className="no-print" style={{ marginBottom:14 }}>
            <div style={{ fontSize:13, fontWeight:700, marginBottom:12 }}>📈 Select Terms to Combine</div>
            <div style={{ display:"flex", gap:18, alignItems:"center", flexWrap:"wrap" }}>
              {termList.length===0 ? <span style={{fontSize:12,color:C.textMuted}}>No terms available.</span> : termList.map(t => (
                <Toggle key={t.id} value={cumTermIds.includes(t.id)}
                  onChange={v => setCumTermIds(p => v ? [...p, t.id] : p.filter(x=>x!==t.id))}
                  label={t.year_name ? `${t.name} · ${t.year_name}` : t.name}/>
              ))}
              <span style={{ marginLeft:"auto", fontSize:12, color:C.textMid }}>
                Combining <strong>{cumTermIds.length}</strong> term(s)
              </span>
            </div>
          </Card>
          {cumLoading ? (
            <Card><div style={{padding:"24px 0",textAlign:"center",fontSize:12,color:C.textMuted}}>Loading cumulative…</div></Card>
          ) : !cum || !cum.subjects?.length ? (
            <Card><div style={{padding:"24px 0",textAlign:"center",fontSize:12,color:C.textMuted}}>No cumulative data for the selected terms.</div></Card>
          ) : (
          <Card className="print-area" style={{ padding:0 }}>
            <div style={{ padding:"14px 16px", borderBottom:`1px solid ${C.border}`, display:"flex", justifyContent:"space-between", flexWrap:"wrap", gap:8 }}>
              <div>
                <div style={{ fontSize:14, fontWeight:700 }}>{cum.student?.name}</div>
                <div style={{ fontSize:11, color:C.textMuted }}>{cum.student?.sid} · {cum.student?.class_name}</div>
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:11, color:C.textMuted }}>Cumulative Average</div>
                <div style={{ fontSize:18, fontWeight:800, color:C.accentDark }}>{cum.overall?.average}% <Badge color={letterColor(cum.overall?.grade)} size="sm">{cum.overall?.grade}</Badge></div>
                <div style={{ fontSize:11, color:C.textMid }}>Position {ordinal(cum.overall?.position)} of {cum.overall?.class_size}</div>
              </div>
            </div>
            <table style={{ width:"100%", borderCollapse:"collapse" }}>
              <thead>
                <tr style={{ background:"#F8FAFC", borderBottom:`1px solid ${C.border}` }}>
                  <th style={{ padding:"10px 14px", textAlign:"left", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase" }}>Subject</th>
                  {cum.terms?.map(t => <th key={t.id} style={{ padding:"10px 10px", textAlign:"center", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase" }}>{t.name}</th>)}
                  <th style={{ padding:"10px 10px", textAlign:"center", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase" }}>Average</th>
                  <th style={{ padding:"10px 10px", textAlign:"center", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase" }}>Grade</th>
                </tr>
              </thead>
              <tbody>
                {cum.subjects.map(s => (
                  <tr key={s.subject} style={{ borderBottom:`1px solid ${C.border}` }}>
                    <td style={{ padding:"9px 14px", fontSize:12, fontWeight:600 }}>{s.subject}</td>
                    {cum.terms?.map(t => <td key={t.id} style={{ padding:"9px 10px", textAlign:"center", fontSize:12 }}>{s.per_term?.[t.id] ?? "—"}</td>)}
                    <td style={{ padding:"9px 10px", textAlign:"center", fontSize:13, fontWeight:700, color:s.average>=60?C.accentDark:s.average>=40?C.amber:C.coral }}>{s.average}</td>
                    <td style={{ padding:"9px 10px", textAlign:"center" }}><Badge color={letterColor(s.grade)} size="sm">{s.grade}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          )}
        </div>
      )}

      {/* ── REPORT CARD ── pick a class, then print single/bulk from the roster */}
      {tab==="reportcard" && (
        <div>
          <div className="no-print" style={{ display:"flex", gap:10, marginBottom:14, alignItems:"flex-end", flexWrap:"wrap" }}>
            <Sel label="Class" value={rcClassId} onChange={setRcClassId} options={[{value:"",label:"Select class…"}, ...classList.map(c=>({value:String(c.id),label:c.name}))]} style={{ width:200 }}/>
            <Sel label="Term"  value={rcTerm}    onChange={setRcTerm}    options={termList.map(t=>({value:String(t.id),label:t.year_name?`${t.name} · ${t.year_name}`:t.name}))} style={{ width:200 }}/>
            <Btn variant="primary" size="sm" onClick={printSelectedSheets} disabled={rcBusy || rcSelected.size===0}>
              {rcBusy ? "Preparing…" : `🖨 Download Selected (${rcSelected.size})`}
            </Btn>
            <Btn variant="secondary" size="sm" onClick={emailSelectedSheets} disabled={rcBusy || rcSelected.size===0}>
              {`✉ Email to Parents (${rcSelected.size})`}
            </Btn>
          </div>

          <Card className="no-print" style={{ padding:0 }}>
            {!rcClassId ? (
              <div style={{ padding:"32px 0", textAlign:"center", fontSize:12, color:C.textMuted }}>Select a class to list its students.</div>
            ) : rcRosterLoading ? (
              <div style={{ padding:"32px 0", textAlign:"center", fontSize:12, color:C.textMuted }}>Loading students…</div>
            ) : rcRoster.length===0 ? (
              <div style={{ padding:"32px 0", textAlign:"center", fontSize:12, color:C.textMuted }}>No students in this class.</div>
            ) : (
              <div style={{ overflowX:"auto" }}>
                <table style={{ width:"100%", borderCollapse:"collapse", minWidth:520 }}>
                  <thead>
                    <tr style={{ background:"#F8FAFC", borderBottom:`1px solid ${C.border}` }}>
                      <th style={{ padding:"10px 14px", width:44, textAlign:"center" }}>
                        <input type="checkbox" checked={rcAllSelected} onChange={toggleAllRc} style={{ width:15, height:15, cursor:"pointer" }} title="Select all"/>
                      </th>
                      {["Student","Student ID","Parent Email","Report Sheet"].map(h=><th key={h} style={{ padding:"10px 14px", textAlign:"left", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase", letterSpacing:".5px" }}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rcRoster.map((s,i)=>(
                      <tr key={s.id} style={{ borderBottom:`1px solid ${C.border}`, background: rcSelected.has(s.id) ? C.accentLight : "transparent" }}>
                        <td style={{ padding:"9px 14px", textAlign:"center" }}>
                          <input type="checkbox" checked={rcSelected.has(s.id)} onChange={()=>toggleOneRc(s.id)} style={{ width:15, height:15, cursor:"pointer" }}/>
                        </td>
                        <td style={{ padding:"9px 14px" }}><div style={{ display:"flex", alignItems:"center", gap:9 }}><Avatar initials={s.avatar} size={26} color={[C.accent,C.sky,C.purple,C.amber,C.coral][i%5]}/><span style={{ fontSize:12, fontWeight:600 }}>{s.name}</span></div></td>
                        <td style={{ padding:"9px 14px", fontSize:11, color:C.textMuted, fontFamily:"monospace" }}>{s.student_id||s.id}</td>
                        <td style={{ padding:"9px 14px", fontSize:11, color: s.guardian_email ? C.textMid : C.coral }}>{s.guardian_email || "No email"}</td>
                        <td style={{ padding:"9px 14px", whiteSpace:"nowrap" }}>
                          <Btn size="sm" variant="secondary" onClick={()=>printOneSheet(s.id)} disabled={rcBusy}>🖨 Print</Btn>{" "}
                          <Btn size="sm" variant="secondary" onClick={()=>emailOneSheet(s.id)} disabled={rcBusy || !s.guardian_email}>✉ Email</Btn>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          {rcError && <div className="no-print" style={{ marginTop:12, padding:"9px 12px", borderRadius:8, background:C.coralLight, color:C.coral, fontSize:12, fontWeight:600 }}>{rcError}</div>}

          {/* Printable sheets — hidden on screen, one per (selected) student when printing */}
          <div className="print-only">
            {sheets.map((data,i)=><ReportSheet key={i} rc={data}/>)}
          </div>
        </div>
      )}

      {tab==="attendance" && <AttendanceSummaryTab flash={flash}/>}

      {tab==="broadsheet" && <BroadsheetTab flash={flash} classOptions={classOptsScoped}/>}

      {tab==="remarks" && <RemarkSettings flash={flash}/>}

      {/* CA Config Modal */}
      {showCAConfig && (
        <Modal title="⚙️ Continuous Assessment Settings" onClose={caSaving ? () => {} : () => setShowCAConfig(false)} width={580}>
          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            {/* Scope: the default set (all classes) or one class's override */}
            <div>
              <Sel label="Applies to" value={caClassId} onChange={switchCaScope}
                   options={[{ value:"", label:"Default (all classes)" }, ...classList.map(c => ({ value:String(c.id), label:c.name }))]}/>
              <div style={{ fontSize:11, color:C.textMuted, marginTop:6 }}>
                {caClassId
                  ? (caInherited
                      ? "This class currently uses the default. Saving creates a C.A. set just for this class; other classes are unaffected."
                      : "Editing this class's own C.A. set. Other classes keep the default.")
                  : "Editing the default set used by every class that doesn't have its own."}
              </div>
            </div>

            {/* Mode toggle */}
            <div>
              <div style={{ fontSize:11, fontWeight:700, color:C.textMid, textTransform:"uppercase", letterSpacing:".4px", marginBottom:6 }}>Assessment Structure</div>
              <div style={{ display:"flex", gap:2, background:"#F1F5F9", borderRadius:10, padding:4 }}>
                {[["separate","Separate assessments"],["cumulative","Cumulative assessment"]].map(([v,l]) => (
                  <button key={v} onClick={() => switchCaMode(v)}
                    style={{ flex:1, padding:"8px 12px", borderRadius:8, border:"none", fontSize:12, fontWeight:600, cursor:"pointer",
                      background:caMode===v?C.surface:"transparent", color:caMode===v?C.text:C.textMid,
                      boxShadow:caMode===v?"0 1px 4px rgba(0,0,0,.08)":"none" }}>{l}</button>
                ))}
              </div>
              <div style={{ fontSize:11, color:C.textMuted, marginTop:6 }}>
                {caMode==="cumulative"
                  ? "One combined C.A. score, plus the Exam."
                  : "Several separate C.A. components (e.g. 1st C.A., 2nd C.A., Assignment), plus the Exam."}
              </div>
            </div>

            {/* Component rows — CA components then the Exam */}
            <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
              {caEdit.map((c, i) => (
                <div key={i} style={{ display:"grid", gridTemplateColumns:"auto 1fr 92px auto", gap:10, alignItems:"center", padding:"9px 12px", borderRadius:9, border:`1px solid ${c.is_exam?C.accent:C.border}`, background:c.is_exam?C.accentLight:(c.is_enabled?"#F8FAFC":"#fff") }}>
                  <input type="checkbox" checked={c.is_enabled} title="Enabled" onChange={e => setCaField(i,"is_enabled",e.target.checked)} style={{ width:15, height:15, cursor:"pointer" }}/>
                  <input value={c.label} onChange={e => setCaField(i,"label",e.target.value)}
                    style={{ padding:"6px 10px", borderRadius:7, border:`1px solid ${C.border}`, fontSize:13, outline:"none", color:C.text }}
                    onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>e.target.style.borderColor=C.border}/>
                  <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                    <input type="number" min={0} max={100} value={c.max_score} onChange={e => setCaField(i,"max_score",Math.max(0,Math.min(100,parseInt(e.target.value)||0)))}
                      style={{ width:54, padding:"6px 8px", borderRadius:7, border:`1px solid ${C.border}`, fontSize:13, outline:"none", textAlign:"center", color:C.text }}
                      onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>e.target.style.borderColor=C.border}/>
                    <span style={{ fontSize:11, color:C.textMuted }}>max</span>
                  </div>
                  {c.is_exam
                    ? <Badge color="green" size="sm">Exam</Badge>
                    : (caMode==="separate" && caComps.length>1
                        ? <button onClick={() => removeCaComp(i)} title="Remove component" style={{ border:"none", background:"transparent", cursor:"pointer", fontSize:14, opacity:.7 }}>🗑</button>
                        : <span/>)}
                </div>
              ))}
            </div>

            {caMode==="separate" && (
              <Btn size="sm" variant="secondary" onClick={addCaComp} style={{ alignSelf:"flex-start" }}>+ Add C.A. component</Btn>
            )}

            <div style={{ padding:"9px 12px", borderRadius:9, fontSize:12, fontWeight:700,
              background: caEditTotal===100 ? C.accentLight : C.amberLight,
              color:      caEditTotal===100 ? C.accentDark  : "#92400E" }}>
              Total (enabled): {caEditTotal} / 100 {caEditTotal===100 ? "✅" : "⚠️ Usually equals 100"}
            </div>

            <div style={{ display:"flex", gap:9, justifyContent:"flex-end", alignItems:"center", marginTop:4, flexWrap:"wrap" }}>
              {caClassId && !caInherited && (
                <Btn variant="ghost" onClick={resetCaToDefault} disabled={caSaving} style={{ marginRight:"auto" }}>↺ Reset to default</Btn>
              )}
              <Btn variant="secondary" onClick={() => setShowCAConfig(false)} disabled={caSaving}>Cancel</Btn>
              <Btn variant="primary" onClick={saveCAConfig} disabled={caSaving}>{caSaving?"Saving…":(caClassId?"💾 Save for this class":"💾 Save Settings")}</Btn>
            </div>
          </div>
        </Modal>
      )}

      {toast && <div className="no-print" style={{ position:"fixed", bottom:26, right:26, zIndex:2000, background:C.navy, color:"#fff", padding:"11px 18px", borderRadius:11, fontSize:12, fontWeight:600, boxShadow:"0 8px 28px rgba(0,0,0,.2)", borderLeft:`4px solid ${C.accent}` }}>{toast}</div>}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// TIMETABLE  — editable period intervals, inline cell editing
// ═══════════════════════════════════════════════════════════════════════════════
const DEFAULT_PERIODS = [
  "7:30 – 8:10","8:10 – 8:50","8:50 – 9:30","9:30 – 10:10",
  "10:10 – 10:30 (Break)","10:30 – 11:10","11:10 – 11:50",
  "11:50 – 12:30","12:30 – 1:10 (Lunch)","1:10 – 1:50","1:50 – 2:30",
];
const SUBJ_COLORS = {
  Mathematics:"#3B82F622", "English Language":"#2ECC9A22", Biology:"#F59E0B22",
  Physics:"#8B5CF622", Chemistry:"#EF444422", History:"#6EE7B722",
  Geography:"#14B8A622", "Agricultural Science":"#F9731622", "Civic Education":"#D1D5DB",
  "Computer Studies":"#3B82F611", Break:"#F3F4F6", Lunch:"#F3F4F6",
  Assembly:"#F8FAFC", "Free Period":"#F8FAFC",
};
const ALL_SUBJECTS = [...SUBJECTS, "Break","Lunch","Assembly","Free Period"];
const FILL = {
  0:["Mathematics","English Language","Biology","Physics","Chemistry","History","Break","Geography","Lunch","Computer Studies","Civic Education"],
  1:["English Language","Mathematics","Physics","Chemistry","Biology","Break","History","Mathematics","Lunch","Geography","Agricultural Science"],
  2:["Biology","Physics","English Language","History","Break","Mathematics","Chemistry","Civic Education","Lunch","Computer Studies","Geography"],
  3:["Chemistry","Geography","Mathematics","Break","English Language","Biology","Physics","History","Lunch","Agricultural Science","Computer Studies"],
  4:["History","Chemistry","Break","Geography","Mathematics","Physics","English Language","Biology","Lunch","Civic Education","Agricultural Science"],
};

const Timetable = () => {
  const [periods, setPeriods] = useState(DEFAULT_PERIODS.map((p,i) => ({ id:i, label:p })));
  const [editPeriodModal, setEditPeriodModal] = useState(false);
  const [grid, setGrid] = useState(() => {
    const g = {};
    DAYS.forEach((d,di) => DEFAULT_PERIODS.forEach((_,pi) => { g[`${di}-${pi}`] = FILL[di]?.[pi] || "Mathematics"; }));
    return g;
  });

  const isBreak = label => /break|lunch|assembly/i.test(label);

  return (
    <div className="fi">
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16, gap:10, flexWrap:"wrap" }}>
        <div style={{ display:"flex", gap:9, alignItems:"center" }}>
          <Sel label="" value="JSS 3A"    onChange={() => {}} options={CLASSES.map(c=>({value:c,label:c}))} style={{ width:150 }}/>
          <Sel label="" value="2nd Term"  onChange={() => {}} options={["1st Term","2nd Term","3rd Term"].map(t=>({value:t,label:t}))} style={{ width:140 }}/>
        </div>
        <div style={{ display:"flex", gap:9 }}>
          <Btn variant="secondary" size="sm" onClick={() => setEditPeriodModal(true)}>⏱ Edit Periods</Btn>
          <Btn variant="secondary" size="sm">📥 Export PDF</Btn>
          <Btn variant="primary"   size="sm">💾 Save Timetable</Btn>
        </div>
      </div>

      <Card style={{ padding:0, overflowX:"auto" }}>
        <table style={{ width:"100%", borderCollapse:"collapse", minWidth:700 }}>
          <thead>
            <tr style={{ background:C.navy }}>
              <th style={{ padding:"10px 12px", color:"#C8D8E8", fontSize:10, fontWeight:700, textTransform:"uppercase", width:140 }}>Period / Time</th>
              {DAYS.map(d => <th key={d} style={{ padding:"10px 12px", color:"#C8D8E8", fontSize:12, fontWeight:600 }}>{d}</th>)}
            </tr>
          </thead>
          <tbody>
            {periods.map((p, pi) => {
              const brk = isBreak(p.label);
              return (
                <tr key={p.id} style={{ borderBottom:`1px solid ${C.border}`, background:brk?"#F8FAFC":"transparent" }}>
                  <td style={{ padding:"7px 11px" }}>
                    <div style={{ fontSize:10, fontWeight:700, color:C.textMid, lineHeight:1.4 }}>{p.label}</div>
                  </td>
                  {DAYS.map((d, di) => {
                    const key  = `${di}-${pi}`;
                    const subj = grid[key] || "";
                    const isBreakCell = /break|lunch|assembly|free/i.test(subj);
                    return (
                      <td key={d} style={{ padding:"4px 5px" }}>
                        {isBreakCell ? (
                          <div style={{ padding:"7px 8px", borderRadius:7, background:"#F3F4F6", textAlign:"center", fontSize:11, color:C.textMid, fontStyle:"italic" }}>{subj}</div>
                        ) : (
                          <select value={subj} onChange={e => setGrid(g => ({ ...g, [key]:e.target.value }))}
                            style={{ width:"100%", padding:"6px 5px", borderRadius:7, border:"1.5px solid transparent", fontSize:11, fontWeight:600,
                              outline:"none", cursor:"pointer", color:C.text, background:SUBJ_COLORS[subj]||"#F8FAFC", transition:"border .15s" }}
                            onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>e.target.style.borderColor="transparent"}>
                            {ALL_SUBJECTS.map(s => <option key={s} value={s} style={{ color:C.text, background:C.surface }}>{s}</option>)}
                          </select>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      {/* Period editor modal */}
      {editPeriodModal && (
        <Modal title="⏱ Edit Time Periods" onClose={() => setEditPeriodModal(false)} width={480}>
          <p style={{ fontSize:12, color:C.textMid, marginBottom:14 }}>Edit, add or remove periods. Mark break/lunch periods by including those words in the label.</p>
          <div style={{ display:"flex", flexDirection:"column", gap:8, marginBottom:14 }}>
            {periods.map((p, i) => (
              <div key={p.id} style={{ display:"flex", gap:8, alignItems:"center" }}>
                <span style={{ fontSize:12, color:C.textMuted, minWidth:20, textAlign:"right" }}>{i+1}.</span>
                <input value={p.label} onChange={e => setPeriods(ps => ps.map((x,j) => j===i ? {...x,label:e.target.value} : x))}
                  style={{ flex:1, padding:"7px 10px", borderRadius:8, border:`1px solid ${C.border}`, fontSize:12, outline:"none" }}
                  onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>e.target.style.borderColor=C.border}/>
                <Btn size="sm" variant="ghost" onClick={() => setPeriods(ps => ps.filter((_,j) => j!==i))}>🗑</Btn>
              </div>
            ))}
          </div>
          <Btn size="sm" variant="secondary" onClick={() => setPeriods(p => [...p, { id:Date.now(), label:"New Period" }])}>+ Add Period</Btn>
          <div style={{ display:"flex", gap:9, justifyContent:"flex-end", marginTop:16 }}>
            <Btn variant="secondary" onClick={() => setEditPeriodModal(false)}>Cancel</Btn>
            <Btn variant="primary"   onClick={() => setEditPeriodModal(false)}>💾 Save Periods</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
};


// ═══════════════════════════════════════════════════════════════════════════════
// CBT EXAMS LIST
// ═══════════════════════════════════════════════════════════════════════════════
const CBTExams = ({ onNav, onOpenExam, onOpenResults }) => {
  const [exams,   setExams]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter,  setFilter]  = useState("All");
  const [busyId,  setBusyId]  = useState(null);
  const load = () => getExams().then(r => setExams(arrOf(r))).catch(() => setExams([])).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);
  const del = async (exam) => {
    if (!window.confirm(`Delete "${exam.title}"? This removes the exam and its questions permanently.`)) return;
    setBusyId(exam.id);
    try { await deleteExam(exam.id); setExams(p => p.filter(e => e.id !== exam.id)); }
    catch (e) { window.alert(e?.message || e?.data?.message || "Could not delete this exam."); }
    finally { setBusyId(null); }
  };
  const release = async (exam) => {
    if (!window.confirm(`Release results for "${exam.title}" to students?`)) return;
    setBusyId(exam.id);
    try { await updateExamMeta(exam.id, { results_released: 1 }); setExams(p => p.map(e => e.id===exam.id ? { ...e, results_released: 1 } : e)); }
    catch (e) { window.alert(e?.message || e?.data?.message || "Could not release results."); }
    finally { setBusyId(null); }
  };
  const shown = exams.filter(e => filter === "All" || (e.status || "").toLowerCase() === filter.toLowerCase());
  return (
  <div className="fi">
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
      <div style={{ display:"flex", gap:7 }}>
        {["All","Active","Draft","Completed"].map(f => (
          <button key={f} onClick={() => setFilter(f)} style={{ padding:"6px 14px", borderRadius:8, border:`1px solid ${C.border}`, background:filter===f?C.navy:C.surface, color:filter===f?"#fff":C.textMid, fontSize:12, fontWeight:500, cursor:"pointer" }}>{f}</button>
        ))}
      </div>
      <Btn onClick={() => onNav("cbt-create")} variant="primary">+ Create Exam</Btn>
    </div>
    {loading ? (
      <Card style={{ textAlign:"center", color:C.textMuted, fontSize:12, padding:"44px" }}>Loading exams…</Card>
    ) : exams.length === 0 ? (
      <Card style={{ textAlign:"center", padding:"48px 16px" }}>
        <div style={{ fontSize:34, marginBottom:10 }}>💻</div>
        <div style={{ fontSize:15, fontWeight:700, marginBottom:6 }}>No exams yet</div>
        <div style={{ fontSize:13, color:C.textMid, marginBottom:18 }}>Create your first computer-based test, or generate questions in AI Teaching Tools and map them here.</div>
        <Btn onClick={() => onNav("cbt-create")} variant="primary">+ Create Exam</Btn>
      </Card>
    ) : (
    <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:14 }}>
      {shown.map(exam => {
        const st = (exam.status || "draft").toLowerCase();
        return (
        <Card key={exam.id} onClick={() => onOpenExam(exam.id)}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:12 }}>
            <div style={{ width:42, height:42, borderRadius:10, background:C.navy, display:"flex", alignItems:"center", justifyContent:"center", fontSize:20 }}>💻</div>
            <div style={{ display:"flex", gap:6, alignItems:"center" }}>
              <Badge color={st==="active"?"green":st==="draft"?"amber":"gray"}>{st.charAt(0).toUpperCase()+st.slice(1)}</Badge>
              <button title="Delete exam" disabled={busyId===exam.id}
                onClick={e => { e.stopPropagation(); del(exam); }}
                style={{ border:"none", background:"transparent", cursor:"pointer", fontSize:14, opacity:busyId===exam.id?0.4:0.75, lineHeight:1 }}>🗑</button>
            </div>
          </div>
          <div style={{ fontSize:14, fontWeight:700, marginBottom:3 }}>{exam.title}</div>
          <div style={{ fontSize:11, color:C.textMuted, marginBottom:12 }}>{[exam.class_name, exam.subject_name, exam.exam_type].filter(Boolean).join(" · ")}</div>
          <div style={{ display:"flex", gap:14, borderTop:`1px solid ${C.border}`, paddingTop:11 }}>
            <div style={{ textAlign:"center" }}><div style={{ fontSize:15, fontWeight:700 }}>{exam.total_marks ?? "—"}</div><div style={{ fontSize:9, color:C.textMuted }}>Marks</div></div>
            <div style={{ textAlign:"center" }}><div style={{ fontSize:15, fontWeight:700 }}>{exam.duration}</div><div style={{ fontSize:9, color:C.textMuted }}>Minutes</div></div>
            <div style={{ flex:1 }}/>
            {!exam.show_score && !exam.results_released && (
              <Btn size="sm" variant="ghost" disabled={busyId===exam.id} onClick={e => { e.stopPropagation(); release(exam); }}>📣 Release</Btn>
            )}
            <Btn size="sm" variant="ghost" onClick={e => { e.stopPropagation(); onOpenResults(exam.id); }}>📊 Results</Btn>
            <Btn size="sm" variant="secondary" onClick={e => { e.stopPropagation(); onOpenExam(exam.id); }}>Take / Preview</Btn>
          </div>
        </Card>
      );})}
      <button onClick={() => onNav("cbt-create")}
        style={{ border:`2px dashed ${C.border}`, borderRadius:14, padding:"26px 16px", background:"transparent", cursor:"pointer", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:9, transition:"all .15s" }}
        onMouseEnter={e => { e.currentTarget.style.borderColor=C.accent; e.currentTarget.style.background=C.accentLight; }}
        onMouseLeave={e => { e.currentTarget.style.borderColor=C.border; e.currentTarget.style.background="transparent"; }}>
        <span style={{ fontSize:28 }}>+</span><span style={{ fontSize:13, fontWeight:600, color:C.textMid }}>Create New Exam</span>
      </button>
    </div>
    )}
  </div>
  );
};

// ── CBT CREATE ────────────────────────────────────────────────────────────────
const EXAM_TYPES = [{value:"mid-term",label:"Mid-Term"},{value:"final",label:"Final Exam"},{value:"quiz",label:"Class Quiz"},{value:"ca",label:"C.A. Test"}];

const CBTCreate = ({ onNav }) => {
  const [tab,          setTab]          = useState("details");
  const [title,        setTitle]        = useState("");
  const [classId,      setClassId]      = useState("");
  const [subjectId,    setSubjectId]    = useState("");
  const [termId,       setTermId]       = useState("");
  const [examType,     setExamType]     = useState("mid-term");
  const [instructions, setInstructions] = useState("");
  const [duration,     setDuration]     = useState("60");
  const [questions,    setQuestions]    = useState([]);   // fresh, empty
  const [editingQ,     setEditingQ]     = useState(null);
  const [settings,     setSettings]     = useState({ shuffle_q:true, shuffle_opts:true, show_score:false, prevent_copy:true, one_at_a_time:false });
  const [startAt,      setStartAt]      = useState("");
  const [endAt,        setEndAt]        = useState("");

  const [classList,    setClassList]    = useState([]);
  const [subjectList,  setSubjectList]  = useState([]);
  const [termList,     setTermList]     = useState([]);
  const [saving,       setSaving]       = useState(false);
  const [toast,        setToast]        = useState("");
  const [myAssign,     setMyAssign]     = useState(null);   // teacher scope

  const flash = msg => { setToast(msg); setTimeout(() => setToast(""), 2800); };

  // A teacher may only create exams for subjects they teach in their classes.
  const notAdmin = !!myAssign && !myAssign.is_admin;
  const allowedClassIds = notAdmin ? new Set((myAssign.class_ids||[]).map(Number)) : null;
  const classesScoped = allowedClassIds ? classList.filter(c => allowedClassIds.has(Number(c.id))) : classList;
  const subjectsFor = cid => {
    if (!notAdmin) return subjectList;
    const ids = new Set((myAssign.teaching||[]).filter(t => String(t.class_id) === String(cid)).map(t => Number(t.subject_id)));
    return subjectList.filter(s => ids.has(Number(s.id)));
  };

  useEffect(() => {
    let cancelled = false;
    getMyAssignments().then(res => { if (!cancelled) setMyAssign(res?.data ?? res ?? null); }).catch(() => {});
    getClasses().then(res => { if (!cancelled) setClassList(arrOf(res)); }).catch(() => {});
    getSubjects().then(res => { if (!cancelled) setSubjectList(arrOf(res)); }).catch(() => {});
    getTerms().then(res => { if (!cancelled) { const l = arrOf(res); setTermList(l); if (l.length) setTermId(String((l.find(t=>Number(t.is_current)===1)||l[l.length-1]).id)); } }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Keep a teacher's class/subject selection within what they're assigned to.
  useEffect(() => {
    if (!notAdmin) return;
    const allowed = classesScoped.map(c => String(c.id));
    if (allowed.length && !allowed.includes(String(classId))) setClassId(allowed[0]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myAssign, classList]);
  useEffect(() => {
    if (!notAdmin) return;
    const subs = subjectsFor(classId).map(s => String(s.id));
    if (!subs.includes(String(subjectId))) setSubjectId(subs[0] || "");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myAssign, subjectList, classId]);

  const totalMarks = questions.reduce((a,q) => a + (Number(q.marks)||0), 0);

  const addQ = type => {
    const nq = { id:Date.now(), type, marks:type==="mcq"?2:type==="short"?5:10, text:"", options:type==="mcq"?["","","",""]:[], answer:0 };
    setQuestions(p => [...p, nq]);
    setEditingQ(nq.id);
    setTab("questions");
  };

  const save = async status => {
    if (!title.trim())                     { flash("Enter an exam title."); setTab("details"); return; }
    if (!classId || !subjectId || !termId) { flash("Select class, subject and term."); setTab("details"); return; }
    setSaving(true);
    try {
      await createExam({
        class_id: Number(classId), subject_id: Number(subjectId), term_id: Number(termId),
        title: title.trim(), exam_type: examType, duration: Number(duration),
        total_marks: totalMarks, pass_mark: Math.round(totalMarks*0.5), status,
        shuffle_q: settings.shuffle_q?1:0, shuffle_opts: settings.shuffle_opts?1:0, show_score: settings.show_score?1:0,
        questions: questions.map(q => ({
          type: q.type, question: q.text, options: q.options, marks: Number(q.marks)||0,
          answer: q.type==="mcq" ? String(q.answer) : "",
        })),
      });
      flash(status==="active" ? "Exam published!" : "Draft saved.");
      setTimeout(() => onNav("cbt"), 800);
    } catch (e) { flash("Save failed: " + (e?.message || "error")); }
    finally { setSaving(false); }
  };

  return (
    <div className="fi">
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <Btn onClick={() => onNav("cbt")} variant="secondary" size="sm">← Back</Btn>
        <div style={{ display:"flex", gap:9 }}>
          <Btn variant="secondary" onClick={() => save("draft")} disabled={saving}>💾 Draft</Btn>
          <Btn variant="navy" onClick={() => save("active")} disabled={saving}>{saving ? "Saving…" : "🚀 Publish"}</Btn>
        </div>
      </div>
      <Tabs tabs={[{id:"details",label:"Exam Details"},{id:"questions",label:`Questions (${questions.length})`},{id:"settings",label:"Settings"}]} active={tab} onChange={setTab}/>
      <div style={{ marginTop:16 }}>
        {tab==="details" && (
          <div style={{ display:"grid", gridTemplateColumns:"1fr 310px", gap:16 }}>
            <Card>
              <div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>Exam Information</div>
              <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
                <Input label="Exam Title" value={title} onChange={setTitle} placeholder="e.g. Mathematics Mid-Term Exam"/>
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:11 }}>
                  <Sel label="Class" value={classId} onChange={setClassId} options={[{value:"",label:"Select class…"},...classesScoped.map(c=>({value:String(c.id),label:c.name}))]}/>
                  <Sel label="Subject" value={subjectId} onChange={setSubjectId} options={[{value:"",label:"Select subject…"},...subjectsFor(classId).map(s=>({value:String(s.id),label:s.name}))]}/>
                  <Sel label="Term" value={termId} onChange={setTermId} options={[{value:"",label:"Select term…"},...termList.map(t=>({value:String(t.id),label:t.year_name?`${t.name} · ${t.year_name}`:t.name}))]}/>
                  <Sel label="Type" value={examType} onChange={setExamType} options={EXAM_TYPES}/>
                </div>
                <div>
                  <label style={{ fontSize:11, fontWeight:700, color:C.textMid, textTransform:"uppercase", letterSpacing:".4px", display:"block", marginBottom:4 }}>Instructions</label>
                  <RichArea value={instructions} onChange={setInstructions} placeholder="e.g. Answer all questions carefully."/>
                </div>
              </div>
            </Card>
            <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
              <Card>
                <div style={{ fontSize:13, fontWeight:700, marginBottom:13 }}>Time & Scoring</div>
                <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:14 }}>
                  <input type="range" min={5} max={180} value={duration} onChange={e=>setDuration(e.target.value)} style={{ flex:1 }}/>
                  <div style={{ padding:"5px 11px", borderRadius:8, background:C.navy, color:"#fff", fontSize:13, fontWeight:700, minWidth:46, textAlign:"center" }}>{duration}m</div>
                </div>
                {[["Questions",questions.length],["Total Marks",totalMarks],["Pass Mark",Math.round(totalMarks*.5)]].map(([l,v]) => (
                  <div key={l} style={{ display:"flex", justifyContent:"space-between", padding:"8px 0", borderTop:`1px solid ${C.border}`, fontSize:12 }}><span style={{ color:C.textMuted }}>{l}</span><span style={{ fontWeight:700 }}>{v}</span></div>
                ))}
              </Card>
            </div>
          </div>
        )}
        {tab==="questions" && (
          <div style={{ display:"grid", gridTemplateColumns:"1fr 240px", gap:16 }}>
            <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
              {questions.length===0 && (
                <Card style={{ textAlign:"center", color:C.textMuted, fontSize:12 }}>No questions yet — add one below to get started.</Card>
              )}
              {questions.map((q,i) => (
                <Card key={q.id} style={{ borderLeft:`4px solid ${q.type==="mcq"?C.sky:q.type==="short"?C.accent:C.purple}` }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:9 }}>
                    <div style={{ display:"flex", gap:7, alignItems:"center" }}>
                      <span style={{ fontSize:11, fontWeight:700, color:C.textMuted }}>Q{i+1}</span>
                      <Badge color={q.type==="mcq"?"blue":q.type==="short"?"green":"purple"} size="sm">{q.type.toUpperCase()}</Badge>
                      <input type="number" min={1} value={q.marks} onChange={e=>setQuestions(p=>p.map(x=>x.id===q.id?{...x,marks:e.target.value}:x))}
                        style={{ width:46, padding:"3px 6px", borderRadius:6, border:`1px solid ${C.border}`, fontSize:11, textAlign:"center", outline:"none" }}/>
                      <span style={{ fontSize:11, color:C.textMuted }}>marks</span>
                    </div>
                    <div style={{ display:"flex", gap:5 }}>
                      <Btn size="sm" variant="ghost" onClick={() => setEditingQ(editingQ===q.id?null:q.id)}>{editingQ===q.id?"▲ Collapse":"✏️ Edit"}</Btn>
                      <Btn size="sm" variant="ghost" onClick={() => setQuestions(p => p.filter(x=>x.id!==q.id))}>🗑</Btn>
                    </div>
                  </div>
                  {editingQ===q.id ? (
                    <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                      <div>
                        <label style={{ fontSize:10, fontWeight:700, color:C.textMid, textTransform:"uppercase", letterSpacing:".4px", display:"block", marginBottom:4 }}>Question Text</label>
                        <RichArea value={q.text} onChange={v => setQuestions(p => p.map(x => x.id===q.id?{...x,text:v}:x))} placeholder="Type your question here…" minHeight={70}/>
                      </div>
                      {q.type==="mcq" && q.options.map((opt,oi) => (
                        <div key={oi} style={{ display:"flex", alignItems:"center", gap:9 }}>
                          <button onClick={() => setQuestions(p => p.map(x => x.id===q.id?{...x,answer:oi}:x))} title="Mark as correct answer"
                            style={{ width:24, height:24, borderRadius:"50%", border:`2px solid ${q.answer===oi?C.accent:C.border}`, background:q.answer===oi?C.accent:"transparent", cursor:"pointer", fontSize:10, fontWeight:700, color:q.answer===oi?"#fff":C.textMuted }}>
                            {["A","B","C","D"][oi]}
                          </button>
                          <input value={opt} placeholder={`Option ${["A","B","C","D"][oi]}`}
                            onChange={e => setQuestions(p => p.map(x => x.id===q.id?{...x,options:x.options.map((o,k)=>k===oi?e.target.value:o)}:x))}
                            style={{ flex:1, padding:"6px 10px", borderRadius:7, border:`1px solid ${q.answer===oi?C.accent:C.border}`, fontSize:12, outline:"none", color:C.text, background:C.surface }}
                            onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>{if(q.answer!==oi)e.target.style.borderColor=C.border;}}/>
                        </div>
                      ))}
                      {q.type==="mcq" && <div style={{ fontSize:10, color:C.textMuted }}>Tap a letter to mark the correct option.</div>}
                    </div>
                  ) : (
                    <div style={{ fontSize:13, color:q.text?C.text:C.textMuted, fontStyle:q.text?"normal":"italic" }}>{q.text||"Click Edit to add question text…"}</div>
                  )}
                </Card>
              ))}
              <Card style={{ background:"#F8FAFC", border:`2px dashed ${C.border}` }}>
                <div style={{ fontSize:12, fontWeight:600, color:C.textMid, marginBottom:10 }}>Add Question</div>
                <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                  {[["🔘 MCQ","mcq",C.sky],["✏️ Short","short",C.accent],["📄 Essay","essay",C.purple],["✅ True/False","tf",C.amber],["___ Fill Blank","fill",C.coral]].map(([l,v,col]) => (
                    <button key={v} onClick={() => addQ(v)}
                      style={{ padding:"7px 12px", borderRadius:8, border:`1.5px solid ${C.border}`, background:C.surface, fontSize:12, fontWeight:600, cursor:"pointer", color:C.textMid, transition:"all .15s" }}
                      onMouseEnter={e=>{e.currentTarget.style.borderColor=col;e.currentTarget.style.background=col+"14";}}
                      onMouseLeave={e=>{e.currentTarget.style.borderColor=C.border;e.currentTarget.style.background=C.surface;}}>{l}</button>
                  ))}
                </div>
              </Card>
            </div>
            <Card>
              <div style={{ fontSize:12, fontWeight:700, marginBottom:10 }}>Navigator</div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                {questions.map((q,i) => (
                  <button key={q.id} onClick={() => setEditingQ(q.id===editingQ?null:q.id)}
                    style={{ width:30, height:30, borderRadius:7, border:`1.5px solid ${editingQ===q.id?C.accent:C.border}`, background:editingQ===q.id?C.accentLight:C.surface, color:C.text, fontSize:11, fontWeight:700, cursor:"pointer" }}>{i+1}</button>
                ))}
              </div>
            </Card>
          </div>
        )}
        {tab==="settings" && (
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
            <Card>
              <div style={{ fontSize:13, fontWeight:700, marginBottom:13 }}>Security & Display</div>
              {[["Shuffle question order","shuffle_q"],["Shuffle answer options","shuffle_opts"],["Show score after submission","show_score"],["Prevent copy/paste","prevent_copy"],["One question at a time","one_at_a_time"]].map(([label,key]) => (
                <div key={key} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"9px 0", borderBottom:`1px solid ${C.border}` }}>
                  <span style={{ fontSize:12 }}>{label}</span>
                  <Toggle value={settings[key]} onChange={v => setSettings(p => ({ ...p, [key]: v }))}/>
                </div>
              ))}
            </Card>
            <Card>
              <div style={{ fontSize:13, fontWeight:700, marginBottom:13 }}>Access Control</div>
              <Sel label="Assigned Class" value={classId} onChange={setClassId} options={[{value:"",label:"Select class…"},...classesScoped.map(c=>({value:String(c.id),label:c.name}))]} style={{ marginBottom:12 }}/>
              <Input label="Start Date & Time" value={startAt} onChange={setStartAt} type="datetime-local" style={{ marginBottom:12 }}/>
              <Input label="End Date & Time"   value={endAt}   onChange={setEndAt}   type="datetime-local"/>
            </Card>
          </div>
        )}
      </div>
      {toast && <div className="no-print" style={{ position:"fixed", bottom:26, right:26, zIndex:2000, background:C.navy, color:"#fff", padding:"11px 18px", borderRadius:11, fontSize:12, fontWeight:600, boxShadow:"0 8px 28px rgba(0,0,0,.2)", borderLeft:`4px solid ${C.accent}` }}>{toast}</div>}
    </div>
  );
};

// ── CBT TAKE ──────────────────────────────────────────────────────────────────
const CBTTake = ({ onNav, examId, onOpenExam }) => {
  const [exam,      setExam]      = useState(null);
  const [loading,   setLoading]   = useState(!!examId);
  const [err,       setErr]       = useState("");
  const [picker,    setPicker]    = useState([]);   // exam list when opened with no examId
  const [current,   setCurrent]   = useState(0);
  const [answers,   setAnswers]   = useState({});
  const [timeLeft,  setTimeLeft]  = useState(3600);
  const [submitted, setSubmitted] = useState(false);
  const [shortText, setShortText] = useState({});

  // Parse an options column that may arrive as a JSON string or an array.
  const optsOf = o => Array.isArray(o) ? o : (typeof o === "string" ? (parseJsonLoose(o) || []) : []);

  // Load the selected exam (with its questions), or the exam list to pick from.
  useEffect(() => {
    let cancelled = false;
    setSubmitted(false); setCurrent(0); setAnswers({}); setShortText({}); setErr("");
    if (!examId) { setExam(null); getExams().then(r => { if (!cancelled) setPicker(arrOf(r)); }).catch(() => {}); return; }
    setLoading(true);
    getExam(examId).then(r => {
      if (cancelled) return;
      const d = r?.data ?? r;
      const qs = (d?.questions || []).map(q => ({ ...q, options: optsOf(q.options) }));
      setExam({ ...d, questions: qs });
      setTimeLeft((Number(d?.duration) || 60) * 60);
    }).catch(e => { if (!cancelled) setErr(e?.message || e?.data?.message || "Could not load this exam."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [examId]);

  const qs = exam?.questions || [];
  useEffect(() => {
    if (submitted || !exam) return;
    const t = setInterval(() => setTimeLeft(p => p > 0 ? p-1 : 0), 1000);
    return () => clearInterval(t);
  }, [submitted, exam]);

  const fmt = s => `${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`;
  const answered = Object.keys(answers).length;

  // No exam chosen → let the user pick one to preview.
  if (!examId) return (
    <div className="fi">
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <div style={{ fontSize:16, fontWeight:700 }}>Take / Preview an Exam</div>
        <Btn onClick={() => onNav("cbt")} variant="secondary" size="sm">← All Exams</Btn>
      </div>
      {picker.length === 0
        ? <Card style={{ textAlign:"center", color:C.textMuted, fontSize:13, padding:"44px" }}>No exams available yet. Create one first.</Card>
        : <div style={{ display:"flex", flexDirection:"column", gap:9 }}>
            {picker.map(e => (
              <Card key={e.id} onClick={() => onOpenExam(e.id)} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", cursor:"pointer" }}>
                <div><div style={{ fontSize:14, fontWeight:700 }}>{e.title}</div><div style={{ fontSize:11, color:C.textMuted }}>{[e.class_name,e.subject_name,e.exam_type].filter(Boolean).join(" · ")}</div></div>
                <Btn size="sm" variant="secondary" onClick={ev => { ev.stopPropagation(); onOpenExam(e.id); }}>Open →</Btn>
              </Card>
            ))}
          </div>}
    </div>
  );

  if (loading) return <div style={{ padding:"60px", textAlign:"center", color:C.textMuted, fontSize:13 }}>Loading exam…</div>;
  if (err) return (
    <div style={{ padding:"50px 20px", textAlign:"center" }}>
      <div style={{ fontSize:34, marginBottom:10 }}>⚠️</div>
      <div style={{ fontSize:14, color:C.textMid, marginBottom:16 }}>{err}</div>
      <Btn onClick={() => onNav("cbt")} variant="primary">← Back to Exams</Btn>
    </div>
  );
  if (exam && qs.length === 0) return (
    <div style={{ padding:"50px 20px", textAlign:"center" }}>
      <div style={{ fontSize:34, marginBottom:10 }}>📭</div>
      <div style={{ fontSize:15, fontWeight:700, marginBottom:6 }}>{exam.title}</div>
      <div style={{ fontSize:13, color:C.textMid, marginBottom:16 }}>This exam has no questions yet. Add questions in the editor, or map AI-generated questions to it.</div>
      <Btn onClick={() => onNav("cbt")} variant="primary">← Back to Exams</Btn>
    </div>
  );

  const q = qs[current];

  if (submitted) return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", padding:"60px 20px" }}>
      <div style={{ fontSize:54 }}>✅</div>
      <h2 style={{ fontSize:21, fontWeight:700, marginTop:12 }}>Preview Complete</h2>
      <p style={{ color:C.textMid, marginTop:6, fontSize:13, maxWidth:420, textAlign:"center" }}>This was a preview of <strong>{exam.title}</strong>. Responses in preview mode are not recorded — student submissions will be saved once the student portal is enabled.</p>
      <div style={{ display:"flex", gap:16, marginTop:26 }}>
        <div style={{ padding:"17px 26px", borderRadius:12, background:C.accentLight, textAlign:"center" }}><div style={{ fontSize:24, fontWeight:700, color:C.accentDark }}>{answered}/{qs.length}</div><div style={{ fontSize:11, color:C.textMid, marginTop:2 }}>Answered</div></div>
        <div style={{ padding:"17px 26px", borderRadius:12, background:C.skyLight, textAlign:"center" }}><div style={{ fontSize:24, fontWeight:700, color:C.sky }}>{fmt((Number(exam.duration)||60)*60 - timeLeft)}</div><div style={{ fontSize:11, color:C.textMid, marginTop:2 }}>Time Used</div></div>
      </div>
      <Btn onClick={() => onNav("cbt")} variant="primary" style={{ marginTop:26 }}>Back to Exams</Btn>
    </div>
  );

  return (
    <div className="fi">
      <div style={{ background:C.navy, borderRadius:12, padding:"13px 20px", display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <div>
          <div style={{ color:"#fff", fontSize:14, fontWeight:700 }}>{exam.title} <Badge color="amber" size="sm">Preview</Badge></div>
          <div style={{ color:"#8DA4C0", fontSize:11, marginTop:2 }}>{[exam.class_name,exam.subject_name].filter(Boolean).join(" · ")} · {qs.length} Questions · {exam.duration} Minutes</div>
        </div>
        <div style={{ display:"flex", gap:16, alignItems:"center" }}>
          <div style={{ textAlign:"center" }}><div style={{ color:"#8DA4C0", fontSize:9, textTransform:"uppercase" }}>Answered</div><div style={{ color:"#fff", fontSize:17, fontWeight:700 }}>{answered}/{qs.length}</div></div>
          <div style={{ padding:"8px 16px", borderRadius:9, background:timeLeft<300?C.coral+"22":C.accent+"22", border:`2px solid ${timeLeft<300?C.coral:C.accent}` }}>
            <div style={{ color:timeLeft<300?C.coral:C.accent, fontSize:22, fontWeight:700, fontFamily:"JetBrains Mono,monospace" }}>{fmt(timeLeft)}</div>
          </div>
        </div>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 190px", gap:16 }}>
        <Card>
          <div style={{ display:"flex", gap:7, alignItems:"center", marginBottom:16 }}>
            <span style={{ fontSize:12, fontWeight:700, color:C.textMuted }}>Q{current+1} of {qs.length}</span>
            <Badge color={q.type==="mcq"?"blue":q.type==="short"?"green":"purple"} size="sm">{(q.type||"").toUpperCase()}</Badge>
            <span style={{ fontSize:11, color:C.textMuted }}>{q.marks} mark{q.marks>1?"s":""}</span>
          </div>
          <div style={{ fontSize:15, lineHeight:1.7, marginBottom:20, padding:"13px 16px", background:"#F8FAFC", borderRadius:10, borderLeft:`3px solid ${C.accent}` }}>{q.question}</div>
          {q.type==="mcq" && (
            <div style={{ display:"flex", flexDirection:"column", gap:9 }}>
              {optsOf(q.options).map((opt,oi) => (
                <button key={oi} onClick={() => setAnswers(p => ({...p,[q.id]:oi}))}
                  style={{ padding:"11px 15px", borderRadius:9, border:`2px solid ${answers[q.id]===oi?C.accent:C.border}`, background:answers[q.id]===oi?C.accentLight:C.surface, cursor:"pointer", display:"flex", alignItems:"center", gap:12, transition:"all .15s" }}
                  onMouseEnter={e=>{if(answers[q.id]!==oi)e.currentTarget.style.borderColor=C.borderDark;}}
                  onMouseLeave={e=>{if(answers[q.id]!==oi)e.currentTarget.style.borderColor=C.border;}}>
                  <div style={{ width:26, height:26, borderRadius:"50%", border:`2px solid ${answers[q.id]===oi?C.accent:C.borderDark}`, background:answers[q.id]===oi?C.accent:"transparent", display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:700, color:answers[q.id]===oi?"#fff":C.textMid, flexShrink:0 }}>{["A","B","C","D","E"][oi]||oi+1}</div>
                  <span style={{ fontSize:13, color:answers[q.id]===oi?C.accentDark:C.text, fontWeight:answers[q.id]===oi?600:400 }}>{opt}</span>
                </button>
              ))}
            </div>
          )}
          {(q.type==="short"||q.type==="essay"||q.type==="fill") && (
            <div>
              <RichBar/>
              <textarea value={shortText[q.id]||""} onChange={e => { setShortText(p=>({...p,[q.id]:e.target.value})); setAnswers(p=>({...p,[q.id]:e.target.value})); }}
                placeholder="Type your answer here…"
                style={{ width:"100%", padding:"10px 13px", borderRadius:"0 0 9px 9px", border:`1px solid ${C.border}`, borderTop:"none", fontSize:13, minHeight:q.type==="essay"?180:90, resize:"vertical", outline:"none", fontFamily:"Sora,sans-serif", lineHeight:1.7 }}/>
            </div>
          )}
          {q.type==="tf" && (
            <div style={{ display:"flex", gap:9 }}>
              {["True","False"].map((opt,oi) => (
                <button key={oi} onClick={() => setAnswers(p => ({...p,[q.id]:oi}))}
                  style={{ flex:1, padding:"12px", borderRadius:9, border:`2px solid ${answers[q.id]===oi?C.accent:C.border}`, background:answers[q.id]===oi?C.accentLight:C.surface, cursor:"pointer", fontSize:13, fontWeight:600, color:answers[q.id]===oi?C.accentDark:C.text }}>{opt}</button>
              ))}
            </div>
          )}
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:20 }}>
            <Btn onClick={() => setCurrent(p => Math.max(0,p-1))} variant="secondary" disabled={current===0}>← Previous</Btn>
            {current < qs.length-1
              ? <Btn onClick={() => setCurrent(p => p+1)} variant="primary">Next →</Btn>
              : <Btn onClick={() => setSubmitted(true)} variant="navy">Finish Preview 🚀</Btn>}
          </div>
        </Card>
        <Card>
          <div style={{ fontSize:12, fontWeight:700, marginBottom:10 }}>Question Navigator</div>
          <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
            {qs.map((q2,i) => (
              <button key={q2.id} onClick={() => setCurrent(i)}
                style={{ width:32, height:32, borderRadius:7, border:`2px solid ${current===i?C.accent:answers[q2.id]!==undefined?C.accentDark:C.border}`, background:current===i||answers[q2.id]!==undefined?C.accentLight:C.surface, fontSize:11, fontWeight:700, cursor:"pointer", color:answers[q2.id]!==undefined?C.accentDark:C.textMid }}>{i+1}</button>
            ))}
          </div>
          <div style={{ marginTop:14, display:"flex", flexDirection:"column", gap:5 }}>
            {[["Answered",C.accent],["Current",C.sky],["Not yet",C.border]].map(([l,c]) => (
              <div key={l} style={{ display:"flex", alignItems:"center", gap:7, fontSize:11, color:C.textMid }}>
                <div style={{ width:11, height:11, borderRadius:3, background:c }}/>{l}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// CBT RESULTS & GRADING  — teacher views submissions and grades subjective answers
// ═══════════════════════════════════════════════════════════════════════════════
const CBTResults = ({ examId, onNav }) => {
  const [meta,    setMeta]    = useState(null);
  const [subs,    setSubs]    = useState([]);
  const [loading, setLoading] = useState(true);
  const [err,     setErr]     = useState("");
  const [detail,  setDetail]  = useState(null);   // { submission, questions } when grading one
  const [marks,   setMarks]   = useState({});     // question_id -> awarded (subjective)
  const [saving,  setSaving]  = useState(false);
  const [toast,   setToast]   = useState("");
  const flash = m => { setToast(m); setTimeout(() => setToast(""), 2800); };

  const load = () => {
    setLoading(true); setErr("");
    getExamSubmissions(examId)
      .then(r => { const d = r?.data ?? r; setMeta(d?.exam || null); setSubs(d?.submissions || []); })
      .catch(e => setErr(e?.message || e?.data?.message || "Could not load results."))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [examId]);

  const openDetail = async (subId) => {
    try {
      const r = await getSubmission(subId);
      const d = r?.data ?? r;
      setDetail(d);
      const init = {};
      (d?.questions || []).filter(q => !q.objective).forEach(q => { init[q.id] = q.awarded ?? 0; });
      setMarks(init);
    } catch (e) { flash(e?.message || e?.data?.message || "Could not open submission."); }
  };

  const saveGrades = async () => {
    if (!detail) return;
    setSaving(true);
    try {
      await gradeSubmission(detail.submission.id, marks);
      flash("Grades saved.");
      setDetail(null); load();
    } catch (e) { flash(e?.message || e?.data?.message || "Could not save grades."); }
    finally { setSaving(false); }
  };

  const fmtVal = (q) => {
    const a = q.student_answer;
    if (a === null || a === undefined || a === "") return "—";
    if (q.type === "mcq")  return Array.isArray(q.options) ? (q.options[a] ?? a) : a;
    if (q.type === "tf")   return (a === 0 || a === "0") ? "True" : "False";
    return String(a);
  };

  // ── Grading one submission ──
  if (detail) {
    const objective = (detail.questions || []).filter(q => q.objective).reduce((s,q) => s + (q.awarded||0), 0);
    const subjective = Object.values(marks).reduce((s,m) => s + (Number(m)||0), 0);
    return (
      <div className="fi">
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
          <Btn onClick={() => setDetail(null)} variant="secondary" size="sm">← Back to submissions</Btn>
          <div style={{ fontSize:13, color:C.textMid }}>
            <strong>{detail.submission.student}</strong> · {detail.submission.admission_no} · {detail.submission.exam_title}
          </div>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
          {(detail.questions || []).map((q,i) => (
            <Card key={q.id} style={{ borderLeft:`4px solid ${q.objective ? (q.is_correct?C.accent:C.coral) : C.purple}` }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:10 }}>
                <div style={{ flex:1 }}>
                  <div style={{ display:"flex", gap:7, alignItems:"center", marginBottom:6 }}>
                    <span style={{ fontSize:11, fontWeight:700, color:C.textMuted }}>Q{i+1}</span>
                    <Badge color={q.type==="mcq"?"blue":q.type==="tf"?"amber":q.type==="essay"?"purple":"green"} size="sm">{(q.type||"").toUpperCase()}</Badge>
                    <span style={{ fontSize:11, color:C.textMuted }}>{q.marks} mk</span>
                  </div>
                  <div style={{ fontSize:13, fontWeight:600, marginBottom:8 }}>{q.question}</div>
                  <div style={{ fontSize:12, color:C.textMid }}>
                    <span style={{ color:C.textMuted }}>Answer: </span>
                    <span style={{ whiteSpace:"pre-wrap" }}>{fmtVal(q)}</span>
                  </div>
                  {q.objective && (
                    <div style={{ fontSize:11, marginTop:5, color:q.is_correct?C.accentDark:C.coral, fontWeight:600 }}>
                      {q.is_correct ? "✓ Correct" : "✗ Incorrect"} · correct: {q.type==="mcq" ? (Array.isArray(q.options) && !isNaN(q.answer) ? (q.options[q.answer] ?? q.answer) : q.answer) : (String(q.answer).match(/^(1|true|t|yes)$/i) ? "True" : String(q.answer).match(/^(0|false|f|no)$/i) ? "False" : q.answer)}
                    </div>
                  )}
                </div>
                <div style={{ textAlign:"center", minWidth:96 }}>
                  {q.objective ? (
                    <><div style={{ fontSize:18, fontWeight:700, color:q.is_correct?C.accentDark:C.textMuted }}>{q.awarded}/{q.marks}</div><div style={{ fontSize:9, color:C.textMuted }}>auto</div></>
                  ) : (
                    <>
                      <div style={{ display:"flex", alignItems:"center", gap:4, justifyContent:"center" }}>
                        <input type="number" min={0} max={q.marks} value={marks[q.id] ?? 0}
                          onChange={e => setMarks(p => ({ ...p, [q.id]: Math.max(0, Math.min(Number(q.marks), Number(e.target.value)||0)) }))}
                          style={{ width:52, padding:"6px 8px", borderRadius:7, border:`1px solid ${C.border}`, fontSize:13, textAlign:"center", outline:"none", color:C.text }}/>
                        <span style={{ fontSize:12, color:C.textMuted }}>/{q.marks}</span>
                      </div>
                      <div style={{ fontSize:9, color:C.amber, marginTop:3 }}>award marks</div>
                    </>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
        <div style={{ position:"sticky", bottom:0, marginTop:14, padding:"12px 16px", background:C.surface, border:`1px solid ${C.border}`, borderRadius:11, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <div style={{ fontSize:13 }}>Total: <strong>{objective + subjective}</strong> / {detail.submission.max_score} <span style={{ color:C.textMuted, fontSize:11 }}>(objective {objective} + subjective {subjective})</span></div>
          <Btn variant="primary" onClick={saveGrades} disabled={saving}>{saving ? "Saving…" : "💾 Save Grades"}</Btn>
        </div>
        {toast && <div style={{ position:"fixed", bottom:26, right:26, zIndex:2000, background:C.navy, color:"#fff", padding:"11px 18px", borderRadius:11, fontSize:12, fontWeight:600 }}>{toast}</div>}
      </div>
    );
  }

  // ── Submissions list ──
  return (
    <div className="fi">
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <Btn onClick={() => onNav("cbt")} variant="secondary" size="sm">← All Exams</Btn>
        {meta && <div style={{ fontSize:14, fontWeight:700 }}>{meta.title} <span style={{ fontSize:11, fontWeight:400, color:C.textMuted }}>· {[meta.class_name, meta.subject_name].filter(Boolean).join(" · ")}</span></div>}
      </div>
      {loading ? (
        <Card style={{ textAlign:"center", color:C.textMuted, fontSize:13, padding:"44px" }}>Loading submissions…</Card>
      ) : err ? (
        <Card style={{ textAlign:"center", color:C.coral, fontSize:13, padding:"40px" }}>{err}</Card>
      ) : subs.length === 0 ? (
        <Card style={{ textAlign:"center", padding:"48px 16px" }}><div style={{ fontSize:34, marginBottom:10 }}>📭</div><div style={{ fontSize:15, fontWeight:700, marginBottom:6 }}>No submissions yet</div><div style={{ fontSize:13, color:C.textMid }}>Results appear here once students submit this exam.</div></Card>
      ) : (
        <Card style={{ padding:0, overflow:"hidden" }}>
          <table style={{ width:"100%", borderCollapse:"collapse" }}>
            <thead><tr style={{ background:"#F8FAFC" }}>
              {["Student","Student ID","Score","Status","Submitted",""].map((h,i) => (
                <th key={h} style={{ padding:"10px 14px", textAlign:i>=2&&i<=3?"center":"left", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase" }}>{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {subs.map(s => (
                <tr key={s.id} style={{ borderTop:`1px solid ${C.border}` }}>
                  <td style={{ padding:"10px 14px", fontSize:13, fontWeight:600 }}>{s.first_name} {s.last_name}</td>
                  <td style={{ padding:"10px 14px", fontSize:12, color:C.textMid }}>{s.admission_no}</td>
                  <td style={{ padding:"10px 14px", fontSize:13, fontWeight:700, textAlign:"center" }}>{s.score ?? "—"} / {s.max_score ?? "—"}</td>
                  <td style={{ padding:"10px 14px", textAlign:"center" }}>
                    <Badge color={s.needs_review ? "amber" : "green"} size="sm">{s.needs_review ? "Needs review" : "Graded"}</Badge>
                  </td>
                  <td style={{ padding:"10px 14px", fontSize:11, color:C.textMuted }}>{s.submitted_at ? new Date(s.submitted_at).toLocaleString() : "—"}</td>
                  <td style={{ padding:"10px 14px", textAlign:"right" }}>
                    <Btn size="sm" variant="secondary" onClick={() => openDetail(s.id)}>{s.needs_review ? "Grade" : "Review"}</Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {toast && <div style={{ position:"fixed", bottom:26, right:26, zIndex:2000, background:C.navy, color:"#fff", padding:"11px 18px", borderRadius:11, fontSize:12, fontWeight:600 }}>{toast}</div>}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// AI TEACHING TOOLS  — subject+topic, custom prompts, map to exam, PDF/Word export
// ═══════════════════════════════════════════════════════════════════════════════
const AITools = () => {
  const [tab,            setTab]           = useState("qgen");
  const [notes,          setNotes]         = useState("The Pythagorean theorem states that in a right-angled triangle, the square of the hypotenuse equals the sum of the squares of the other two sides: a² + b² = c².\n\nExample: If a=3 and b=4, then c=√(9+16)=√25=5.");
  const [loading,        setLoading]       = useState(false);
  const [aiQuestions,    setAiQuestions]   = useState([]);
  const [subject,        setSubject]       = useState("Mathematics");
  const [topic,          setTopic]         = useState("Pythagorean Theorem");
  const [lessonClass,    setLessonClass]   = useState("JSS 3");
  const [lessonContent,  setLessonContent] = useState("");
  const [loadingLesson,  setLoadingLesson] = useState(false);
  const [qCount,         setQCount]        = useState("5");
  const [qType,          setQType]         = useState("mcq");
  const [difficulty,     setDifficulty]    = useState("medium");
  const [customQ,        setCustomQ]       = useState("");
  const [customL,        setCustomL]       = useState("");
  const [mapExam,        setMapExam]       = useState("");
  const [mapModal,       setMapModal]      = useState(false);
  const [exams,          setExams]         = useState([]);
  const [mapping,        setMapping]       = useState(false);
  const [toast,          setToast]         = useState(null);
  // Rubric builder
  const [rubType,        setRubType]       = useState("essay");
  const [rubMarks,       setRubMarks]      = useState("20");
  const [rubContent,     setRubContent]    = useState("");
  const [loadingRub,     setLoadingRub]    = useState(false);
  // Chat assistant
  const [chatMsgs,       setChatMsgs]      = useState([]);   // { role, content }
  const [chatInput,      setChatInput]     = useState("");
  const [chatBusy,       setChatBusy]      = useState(false);
  // Performance insights
  const [insClasses,     setInsClasses]    = useState([]);
  const [insTerms,       setInsTerms]      = useState([]);
  const [insStudents,    setInsStudents]   = useState([]);
  const [insClass,       setInsClass]      = useState("");
  const [insStudent,     setInsStudent]    = useState("");
  const [insTerm,        setInsTerm]       = useState("");
  const [insContent,     setInsContent]    = useState("");
  const [loadingIns,     setLoadingIns]    = useState(false);

  const showToast = msg => { setToast(msg); setTimeout(() => setToast(null), 3000); };

  const generateQuestions = useCallback(async () => {
    setLoading(true); setAiQuestions([]);
    try {
      const shape = qType==="mcq"
        ? '[{"type":"mcq","text":"?","options":["A","B","C","D"],"answer":0,"marks":2}]'
        : '[{"type":"'+qType+'","text":"?","model_answer":"expected","marks":5}]';
      const { content } = await aiChat({
        system:"You are an expert Nigerian secondary-school teacher and exam setter. You reply ONLY with valid JSON — no markdown fences, no preamble, no commentary.",
        prompt:`Generate ${qCount} ${qType==="mcq"?"multiple choice":qType==="short"?"short answer":qType==="essay"?"essay":"mixed"} question(s).\nSubject: ${subject}. Topic: ${topic}. Difficulty: ${difficulty}.${customQ?"\n\nAdditional instruction: "+customQ:""}\n\nLesson Notes:\n${notes}\n\nRespond ONLY with a JSON array in exactly this shape:\n${shape}`,
        temperature:0.6, max_tokens:2000,
      });
      const parsed = parseJsonLoose(content);
      if (!Array.isArray(parsed) || !parsed.length) throw new Error("The AI returned an unexpected format. Try again.");
      setAiQuestions(parsed);
    } catch (e) {
      showToast(e?.message || e?.data?.message || "Question generation failed. Check the AI configuration and try again.");
    }
    setLoading(false);
  }, [notes,qCount,qType,difficulty,subject,topic,customQ]);

  const generateLesson = useCallback(async () => {
    setLoadingLesson(true); setLessonContent("");
    try {
      const { content } = await aiChat({
        system:"You are an experienced Nigerian secondary-school teacher who writes clear, well-structured lesson notes using Markdown headings.",
        prompt:`Write a detailed lesson note for Nigerian secondary school students.\nSubject: ${subject}. Topic: ${topic}. Class: ${lessonClass}.${customL?"\n\nAdditional instruction: "+customL:""}\n\nInclude these sections with clear headings: Learning Objectives, Introduction, Main Content (with worked examples), Class Activities, Summary, and Assignment.`,
        temperature:0.7, max_tokens:3000,
      });
      if (!content?.trim()) throw new Error("The AI returned an empty response. Try again.");
      setLessonContent(content);
    } catch (e) {
      showToast(e?.message || e?.data?.message || "Lesson note generation failed. Check the AI configuration and try again.");
    }
    setLoadingLesson(false);
  }, [subject,topic,lessonClass,customL]);

  const generateRubric = useCallback(async () => {
    setLoadingRub(true); setRubContent("");
    try {
      const { content } = await aiChat({
        system:"You are an expert assessment designer for Nigerian secondary schools. Produce clear marking rubrics in Markdown: a table of weighted criteria with short descriptors for each performance band (Excellent / Good / Fair / Poor) and the marks per band, ending with the total.",
        prompt:`Create a detailed marking rubric.\nAssessment: ${subject} — ${topic || "General"}. Type: ${rubType}. Total marks: ${rubMarks}.\n\nBreak the total marks into weighted criteria and show how marks are awarded across the performance bands. Make sure the criteria marks add up to ${rubMarks}.`,
        temperature:0.6, max_tokens:2000,
      });
      if (!content?.trim()) throw new Error("The AI returned an empty response. Try again.");
      setRubContent(content);
    } catch (e) { showToast(e?.message || e?.data?.message || "Rubric generation failed."); }
    setLoadingRub(false);
  }, [subject, topic, rubType, rubMarks]);

  const sendChat = useCallback(async () => {
    const text = chatInput.trim();
    if (!text || chatBusy) return;
    const next = [...chatMsgs, { role:"user", content:text }];
    setChatMsgs(next); setChatInput(""); setChatBusy(true);
    try {
      const { content } = await aiChat({
        system:"You are LearnersForge Assistant, a helpful assistant for teachers and administrators of a Nigerian secondary school. Help with teaching, lesson ideas, explaining concepts, drafting messages to parents, and school administration. Be concise, warm and practical.",
        messages: next.map(m => ({ role:m.role, content:m.content })),
        temperature:0.7, max_tokens:1500,
      });
      setChatMsgs(m => [...m, { role:"assistant", content: content || "…" }]);
    } catch (e) {
      setChatMsgs(m => [...m, { role:"assistant", content:"⚠️ " + (e?.message || e?.data?.message || "Request failed.") }]);
    }
    setChatBusy(false);
  }, [chatInput, chatBusy, chatMsgs]);

  // Insights: load class + term lists once, and the roster when a class is picked.
  useEffect(() => {
    getClasses().then(r => setInsClasses(arrOf(r))).catch(() => {});
    getTerms().then(r => { const l = arrOf(r); setInsTerms(l); if (l.length) setInsTerm(String((l.find(t=>Number(t.is_current)===1)||l[l.length-1]).id)); }).catch(() => {});
  }, []);
  useEffect(() => {
    if (!insClass) { setInsStudents([]); setInsStudent(""); return; }
    getStudents({ class_id:insClass, per_page:100 }).then(r => setInsStudents(arrOf(r, "students").map(normStudent))).catch(() => setInsStudents([]));
  }, [insClass]);

  const generateInsights = useCallback(async () => {
    if (!insStudent || !insTerm) { showToast("Pick a class, student and term first."); return; }
    setLoadingIns(true); setInsContent("");
    try {
      const rc = await getReportCard(insStudent, Number(insTerm)).then(r => r?.data ?? r);
      const rows = (rc?.subjects || []).map(s => `${s.subject}: total ${s.total}/100, grade ${s.grade}, position ${s.position} (class high ${s.highest}, low ${s.lowest})`).join("\n");
      const stu  = insStudents.find(s => String(s.id) === String(insStudent));
      const { content } = await aiChat({
        system:"You are an experienced Nigerian secondary-school academic advisor. Analyse a student's results and give a concise, encouraging, actionable report for the teacher, using short Markdown sections: Overview, Strengths, Areas to Improve, and Recommended Actions.",
        prompt:`Student: ${stu?.name || rc?.student?.name || "Student"} — Class ${rc?.student?.class_name || stu?.class || ""}, ${rc?.term?.name || "this term"}.\n\nSubject results:\n${rows || "No subject scores available."}\n\nOverall: ${rc?.overall?.percentage ?? "n/a"}% (grade ${rc?.overall?.grade ?? "n/a"}), position ${rc?.overall?.position ?? "n/a"} of ${rc?.class_size ?? "n/a"}. Class highest ${rc?.overall?.class_highest ?? "n/a"}%, class lowest ${rc?.overall?.class_lowest ?? "n/a"}%.\n\nWrite the analysis.`,
        temperature:0.6, max_tokens:1600,
      });
      if (!content?.trim()) throw new Error("The AI returned an empty response.");
      setInsContent(content);
    } catch (e) { showToast(e?.message || e?.data?.message || "Insights generation failed."); }
    setLoadingIns(false);
  }, [insStudent, insTerm, insStudents]);

  // Load the real exam list when the map modal opens.
  const openMapModal = () => {
    setMapModal(true);
    getExams().then(r => setExams(arrOf(r))).catch(() => setExams([]));
  };

  const handleMapToExam = async () => {
    if (!mapExam || mapping) return;
    // Map the AI question shape onto the exam_questions shape the backend expects.
    const payload = aiQuestions.map(q => {
      const isMcq = Array.isArray(q.options) && q.options.length > 0;
      return {
        type: isMcq ? "mcq" : (["short","essay","tf","fill"].includes(q.type) ? q.type : "short"),
        question: q.text || q.question || "",
        options: isMcq ? q.options : undefined,
        answer: isMcq ? (q.options[q.answer] ?? q.answer ?? "") : (q.model_answer ?? q.answer ?? ""),
        marks: Number(q.marks) || 2,
      };
    });
    setMapping(true);
    try {
      await addExamQuestions(mapExam, payload);
      const title = exams.find(e => String(e.id) === String(mapExam))?.title || "the exam";
      showToast(`✅ ${payload.length} question(s) added to "${title}".`);
      setMapModal(false);
    } catch (e) {
      showToast(e?.message || e?.data?.message || "Could not add questions to the exam.");
    }
    setMapping(false);
  };

  // ── Exports ──
  const exportQuestions = mode => {
    if (!aiQuestions.length) return;
    const body =
      `<h1>${escHtml(subject)} — ${escHtml(topic || "Questions")}</h1>` +
      aiQuestions.map((q,i) => {
        const opts = Array.isArray(q.options)
          ? q.options.map((o,oi) => `<div class="opt">${["A","B","C","D","E"][oi] || oi+1}. ${escHtml(o)}</div>`).join("")
          : "";
        return `<div class="q"><strong>Q${i+1}.</strong> ${escHtml(q.text || q.question || "")} <span class="mk">(${q.marks || 2} mk)</span>${opts}</div>`;
      }).join("") +
      `<hr/><h2>Answer Key</h2>` +
      aiQuestions.map((q,i) => {
        const ans = Array.isArray(q.options) ? (["A","B","C","D","E"][q.answer] ?? q.answer) : (q.model_answer ?? q.answer ?? "—");
        return `<div class="q"><strong>Q${i+1}.</strong> ${escHtml(ans)}</div>`;
      }).join("");
    const fname = `${subject}-${topic || "questions"}`.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    if (mode === "word") downloadDoc(fname, `${subject} — ${topic}`, body);
    else if (!printDocPdf(`${subject} — ${topic}`, body)) showToast("Allow pop-ups for this site to export as PDF.");
  };

  const exportLesson = mode => {
    if (!lessonContent) return;
    const body = mdToHtml(lessonContent);
    const fname = `lesson-${subject}-${topic || "note"}`.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    if (mode === "word") downloadDoc(fname, `${topic} — ${subject}`, body);
    else if (!printDocPdf(`${topic} — ${subject}`, body)) showToast("Allow pop-ups for this site to export as PDF.");
  };

  return (
    <div className="fi">
      {toast && (
        <div style={{ position:"fixed", bottom:26, right:26, zIndex:2000, background:C.navy, color:"#fff", padding:"11px 18px", borderRadius:11, fontSize:12, fontWeight:600, boxShadow:"0 8px 28px rgba(0,0,0,.2)", borderLeft:`4px solid ${C.accent}` }}>{toast}</div>
      )}
      <div style={{ display:"flex", gap:12, alignItems:"center", padding:"13px 18px", background:"linear-gradient(135deg,#0D1B2A 0%,#1A2E45 100%)", borderRadius:12, marginBottom:18, border:`1px solid ${C.accent}30` }}>
        <div style={{ width:42, height:42, borderRadius:11, background:C.accent+"22", border:`2px solid ${C.accent}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:22 }}>🤖</div>
        <div><div style={{ color:"#fff", fontSize:15, fontWeight:700 }}>AI Teaching Assistant</div><div style={{ color:"#8DA4C0", fontSize:11, marginTop:2 }}>Questions, lesson notes, rubrics, insights & chat — powered by z.ai (GLM)</div></div>
        <div style={{ marginLeft:"auto" }}><Badge color="green">AI Powered</Badge></div>
      </div>
      <Tabs tabs={[{id:"qgen",label:"📝 Question Generator"},{id:"lesson",label:"📖 Lesson Note Creator"},{id:"rubric",label:"📋 Rubric Builder"},{id:"insights",label:"📊 Performance Insights"},{id:"chat",label:"💬 Assistant"}]} active={tab} onChange={setTab}/>

      <div style={{ marginTop:16 }}>
        {/* ── QUESTION GENERATOR ── */}
        {tab==="qgen" && (
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16 }}>
            <Card>
              <div style={{ fontSize:13, fontWeight:700, marginBottom:13 }}>⚙️ Configure Generation</div>
              {/* Subject + Topic */}
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:12 }}>
                <Sel label="Subject" value={subject} onChange={setSubject} options={SUBJECTS.map(s=>({value:s,label:s}))}/>
                <Input label="Topic" value={topic} onChange={setTopic} placeholder="e.g. Pythagoras Theorem"/>
              </div>
              {/* Lesson Notes */}
              <div style={{ marginBottom:12 }}>
                <label style={{ fontSize:11, fontWeight:700, color:C.textMid, textTransform:"uppercase", letterSpacing:".4px", display:"block", marginBottom:4 }}>Lesson Notes</label>
                <RichArea value={notes} onChange={setNotes} placeholder="Paste lesson notes, textbook excerpt or topic summary…" minHeight={130}/>
              </div>
              {/* Config row */}
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:9, marginBottom:11 }}>
                <Sel label="Type"       value={qType}      onChange={setQType}      options={[{value:"mcq",label:"MCQ"},{value:"short",label:"Short Answer"},{value:"essay",label:"Essay"},{value:"mixed",label:"Mixed"}]}/>
                <Sel label="Count"      value={qCount}     onChange={setQCount}     options={["3","5","10","15","20"].map(n=>({value:n,label:n+" questions"}))}/>
                <Sel label="Difficulty" value={difficulty} onChange={setDifficulty} options={[{value:"easy",label:"Easy"},{value:"medium",label:"Medium"},{value:"hard",label:"Hard"}]}/>
              </div>
              {/* Custom prompt */}
              <Input label="Custom Prompt (optional)" value={customQ} onChange={setCustomQ} placeholder="e.g. Focus on real-life applications, avoid calculus…" style={{ marginBottom:12 }}/>
              <Btn onClick={generateQuestions} disabled={loading||!notes.trim()} variant="primary" style={{ width:"100%", justifyContent:"center" }}>
                {loading ? <><span style={{ display:"inline-block", animation:"spin .8s linear infinite", marginRight:6 }}>⟳</span>Generating…</> : "🤖 Generate Questions with AI"}
              </Btn>
            </Card>

            <Card>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:13 }}>
                <div style={{ fontSize:13, fontWeight:700 }}>Generated Questions</div>
                {aiQuestions.length > 0 && (
                  <div style={{ display:"flex", gap:7 }}>
                    <Btn size="sm" variant="secondary" onClick={() => exportQuestions("pdf")}>📥 PDF</Btn>
                    <Btn size="sm" variant="secondary" onClick={() => exportQuestions("word")}>📄 Word</Btn>
                    <Btn size="sm" variant="primary" onClick={openMapModal}>📌 Map to Exam</Btn>
                  </div>
                )}
              </div>
              {loading && (
                <div style={{ display:"flex", flexDirection:"column", gap:8, padding:"10px 0" }}>
                  {[80,60,90,70].map((w,i) => <div key={i} style={{ height:11, borderRadius:5, background:C.border, width:w+"%", animation:"pulse 1.5s infinite", animationDelay:i*.15+"s" }}/>)}
                  <div style={{ textAlign:"center", padding:"16px 0", color:C.textMid, fontSize:12 }}><div style={{ fontSize:22, marginBottom:6 }}>🤖</div>Analysing lesson notes…</div>
                </div>
              )}
              {!loading && aiQuestions.length===0 && (
                <div style={{ textAlign:"center", padding:"38px 16px", color:C.textMuted }}><div style={{ fontSize:34, marginBottom:10 }}>💡</div><div style={{ fontSize:13 }}>Paste lesson notes and click Generate</div></div>
              )}
              {!loading && aiQuestions.map((q,i) => (
                <div key={i} style={{ padding:"11px 13px", borderRadius:9, border:`1px solid ${C.border}`, marginBottom:9, animation:"fadeIn .3s ease", animationDelay:i*.07+"s" }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:7 }}>
                    <div style={{ display:"flex", gap:6, alignItems:"center" }}>
                      <span style={{ fontSize:10, fontWeight:700, color:C.textMuted }}>Q{i+1}</span>
                      <Badge color={q.type==="mcq"?"blue":"green"} size="sm">{q.type==="mcq"?"MCQ":"Short"}</Badge>
                      <span style={{ fontSize:10, color:C.textMuted }}>{q.marks}mk</span>
                    </div>
                    <Btn size="sm" variant="ghost">✏️</Btn>
                  </div>
                  <div style={{ fontSize:12, lineHeight:1.6, marginBottom:7 }}>{q.text}</div>
                  {q.type==="mcq" && q.options && (
                    <div style={{ display:"flex", flexWrap:"wrap", gap:5 }}>
                      {q.options.map((o,oi) => (
                        <span key={oi} style={{ padding:"2px 9px", borderRadius:5, fontSize:11, background:q.answer===oi?C.accentLight:"#F3F4F6", color:q.answer===oi?C.accentDark:C.textMid, fontWeight:q.answer===oi?700:400 }}>
                          {["A","B","C","D"][oi]}. {o}
                        </span>
                      ))}
                    </div>
                  )}
                  {q.model_answer && <div style={{ fontSize:11, color:C.textMid, marginTop:6, fontStyle:"italic" }}>💡 {q.model_answer}</div>}
                </div>
              ))}
            </Card>
          </div>
        )}

        {/* ── LESSON NOTE CREATOR ── */}
        {tab==="lesson" && (
          <div style={{ display:"grid", gridTemplateColumns:"310px 1fr", gap:16 }}>
            <Card>
              <div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>Lesson Plan Details</div>
              <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
                {/* Subject BEFORE topic */}
                <Sel label="Subject" value={subject} onChange={setSubject} options={SUBJECTS.map(s=>({value:s,label:s}))}/>
                <Input label="Topic / Title" value={topic} onChange={setTopic} placeholder="e.g. Pythagorean Theorem"/>
                <Sel label="Class / Form" value={lessonClass} onChange={setLessonClass} options={CLASSES.map(c=>({value:c,label:c}))}/>
                <Sel label="Duration" value="40 minutes" onChange={() => {}} options={["40 minutes","60 minutes","80 minutes"].map(d=>({value:d,label:d}))}/>
                <Sel label="Curriculum" value="nigerian" onChange={() => {}} options={[{value:"nigerian",label:"Nigerian (NERDC)"},{value:"cambridge",label:"Cambridge IGCSE"}]}/>
                {/* Custom prompt */}
                <div>
                  <label style={{ fontSize:11, fontWeight:700, color:C.textMid, textTransform:"uppercase", letterSpacing:".4px", display:"block", marginBottom:4 }}>Custom Prompt (optional)</label>
                  <textarea value={customL} onChange={e => setCustomL(e.target.value)}
                    placeholder="e.g. Include group activity, use Socratic questioning, add a real-world engineering example…"
                    style={{ width:"100%", padding:"8px 10px", borderRadius:8, border:`1px solid ${C.border}`, fontSize:12, resize:"vertical", outline:"none", minHeight:58, fontFamily:"Sora,sans-serif", lineHeight:1.6 }}
                    onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>e.target.style.borderColor=C.border}/>
                </div>
                <Btn onClick={generateLesson} disabled={loadingLesson||!topic.trim()} variant="primary" style={{ justifyContent:"center" }}>
                  {loadingLesson ? "⟳ Creating…" : "🤖 Generate Lesson Note"}
                </Btn>
                {lessonContent && (
                  <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
                    <Btn variant="secondary" style={{ justifyContent:"center" }} onClick={() => exportLesson("pdf")}>📥 Download as PDF</Btn>
                    <Btn variant="secondary" style={{ justifyContent:"center" }} onClick={() => exportLesson("word")}>📄 Export to Word</Btn>
                    <Btn variant="secondary" style={{ justifyContent:"center" }} onClick={() => { setTab("qgen"); setNotes(lessonContent.slice(0,500)); }}>📝 Generate Questions from This Note</Btn>
                  </div>
                )}
              </div>
            </Card>
            <Card>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:13 }}>
                <div style={{ fontSize:13, fontWeight:700 }}>Generated Lesson Note</div>
                {lessonContent && <Badge color="green">AI Generated</Badge>}
              </div>
              {loadingLesson && (
                <div style={{ display:"flex", flexDirection:"column", gap:7, padding:"16px 0" }}>
                  {[100,80,60,90,70,80,50].map((w,i) => <div key={i} style={{ height:10, borderRadius:5, background:C.border, width:w+"%", animation:"pulse 1.5s infinite", animationDelay:i*.1+"s" }}/>)}
                  <div style={{ textAlign:"center", padding:"16px 0", color:C.textMid, fontSize:12 }}>Creating your lesson note…</div>
                </div>
              )}
              {!loadingLesson && !lessonContent && (
                <div style={{ textAlign:"center", padding:"60px 16px", color:C.textMuted }}><div style={{ fontSize:34, marginBottom:10 }}>📖</div><div style={{ fontSize:13 }}>Fill in the details and click Generate</div></div>
              )}
              {!loadingLesson && lessonContent && (
                <div style={{ padding:"13px 16px", background:"#F8FAFC", borderRadius:9, minHeight:400, fontSize:13, lineHeight:1.8, whiteSpace:"pre-wrap", overflow:"auto", maxHeight:540 }}>{lessonContent}</div>
              )}
            </Card>
          </div>
        )}

        {/* ── RUBRIC BUILDER ── */}
        {tab==="rubric" && (
          <div style={{ display:"grid", gridTemplateColumns:"310px 1fr", gap:16 }}>
            <Card>
              <div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>Rubric Details</div>
              <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
                <Sel label="Subject" value={subject} onChange={setSubject} options={SUBJECTS.map(s=>({value:s,label:s}))}/>
                <Input label="Assessment / Topic" value={topic} onChange={setTopic} placeholder="e.g. Essay on Deforestation"/>
                <Sel label="Assessment Type" value={rubType} onChange={setRubType} options={[{value:"essay",label:"Essay"},{value:"practical",label:"Practical"},{value:"project",label:"Project"},{value:"oral",label:"Oral / Presentation"},{value:"lab-report",label:"Lab Report"}]}/>
                <Sel label="Total Marks" value={rubMarks} onChange={setRubMarks} options={["10","20","30","40","50","100"].map(n=>({value:n,label:n+" marks"}))}/>
                <Btn onClick={generateRubric} disabled={loadingRub||!topic.trim()} variant="primary" style={{ justifyContent:"center" }}>
                  {loadingRub ? "⟳ Building…" : "🤖 Generate Rubric"}
                </Btn>
              </div>
            </Card>
            <Card>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:13 }}>
                <div style={{ fontSize:13, fontWeight:700 }}>Generated Rubric</div>
                {rubContent && <Badge color="green">AI Generated</Badge>}
              </div>
              {loadingRub && <div style={{ textAlign:"center", padding:"40px 16px", color:C.textMid, fontSize:12 }}><div style={{ fontSize:22, marginBottom:6 }}>🤖</div>Building marking scheme…</div>}
              {!loadingRub && !rubContent && <div style={{ textAlign:"center", padding:"60px 16px", color:C.textMuted }}><div style={{ fontSize:34, marginBottom:10 }}>📋</div><div style={{ fontSize:13 }}>Fill in the details and click Generate</div></div>}
              {!loadingRub && rubContent && <div style={{ padding:"13px 16px", background:"#F8FAFC", borderRadius:9, minHeight:300, fontSize:13, lineHeight:1.8, whiteSpace:"pre-wrap", overflow:"auto", maxHeight:540 }}>{rubContent}</div>}
            </Card>
          </div>
        )}

        {/* ── PERFORMANCE INSIGHTS ── */}
        {tab==="insights" && (
          <div style={{ display:"grid", gridTemplateColumns:"310px 1fr", gap:16 }}>
            <Card>
              <div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>Analyse a Student</div>
              <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
                <Sel label="Class" value={insClass} onChange={setInsClass} options={[{value:"",label:"— Select class —"}, ...insClasses.map(c=>({value:String(c.id),label:c.name}))]}/>
                <Sel label="Student" value={insStudent} onChange={setInsStudent} options={[{value:"",label: insClass ? "— Select student —" : "Pick a class first"}, ...insStudents.map(s=>({value:String(s.id),label:s.name}))]}/>
                <Sel label="Term" value={insTerm} onChange={setInsTerm} options={insTerms.map(t=>({value:String(t.id),label:t.year_name?`${t.name} · ${t.year_name}`:t.name}))}/>
                <Btn onClick={generateInsights} disabled={loadingIns||!insStudent||!insTerm} variant="primary" style={{ justifyContent:"center" }}>
                  {loadingIns ? "⟳ Analysing…" : "🤖 Generate Insights"}
                </Btn>
                <div style={{ fontSize:11, color:C.textMuted, lineHeight:1.5 }}>Analyses the student's term results — strengths, weak subjects and suggested next steps for the teacher.</div>
              </div>
            </Card>
            <Card>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:13 }}>
                <div style={{ fontSize:13, fontWeight:700 }}>Performance Analysis</div>
                {insContent && <Badge color="green">AI Generated</Badge>}
              </div>
              {loadingIns && <div style={{ textAlign:"center", padding:"40px 16px", color:C.textMid, fontSize:12 }}><div style={{ fontSize:22, marginBottom:6 }}>📊</div>Reading the results…</div>}
              {!loadingIns && !insContent && <div style={{ textAlign:"center", padding:"60px 16px", color:C.textMuted }}><div style={{ fontSize:34, marginBottom:10 }}>📊</div><div style={{ fontSize:13 }}>Select a student and click Generate</div></div>}
              {!loadingIns && insContent && <div style={{ padding:"13px 16px", background:"#F8FAFC", borderRadius:9, minHeight:300, fontSize:13, lineHeight:1.8, whiteSpace:"pre-wrap", overflow:"auto", maxHeight:540 }}>{insContent}</div>}
            </Card>
          </div>
        )}

        {/* ── CHAT ASSISTANT ── */}
        {tab==="chat" && (
          <Card style={{ display:"flex", flexDirection:"column", height:"60vh", minHeight:420, padding:0 }}>
            <div style={{ flex:1, overflowY:"auto", padding:"16px 18px", display:"flex", flexDirection:"column", gap:12 }}>
              {chatMsgs.length===0 && (
                <div style={{ textAlign:"center", margin:"auto", color:C.textMuted, maxWidth:380 }}>
                  <div style={{ fontSize:34, marginBottom:10 }}>💬</div>
                  <div style={{ fontSize:14, fontWeight:700, color:C.textMid, marginBottom:6 }}>Ask the assistant anything</div>
                  <div style={{ fontSize:12, lineHeight:1.6 }}>Lesson ideas, explain a concept for a class, draft a message to parents, plan an activity…</div>
                </div>
              )}
              {chatMsgs.map((m,i) => (
                <div key={i} style={{ alignSelf: m.role==="user"?"flex-end":"flex-start", maxWidth:"78%",
                  background: m.role==="user"?C.accent:"#F1F5F9", color: m.role==="user"?"#fff":C.text,
                  padding:"9px 13px", borderRadius:12, fontSize:13, lineHeight:1.6, whiteSpace:"pre-wrap" }}>{m.content}</div>
              ))}
              {chatBusy && <div style={{ alignSelf:"flex-start", background:"#F1F5F9", color:C.textMuted, padding:"9px 13px", borderRadius:12, fontSize:13 }}>⟳ Thinking…</div>}
            </div>
            <div style={{ borderTop:`1px solid ${C.border}`, padding:"12px 14px", display:"flex", gap:9, alignItems:"flex-end" }}>
              <textarea value={chatInput} onChange={e=>setChatInput(e.target.value)}
                onKeyDown={e=>{ if(e.key==="Enter" && !e.shiftKey){ e.preventDefault(); sendChat(); } }}
                placeholder="Type a message… (Enter to send, Shift+Enter for a new line)"
                rows={1} style={{ flex:1, padding:"10px 12px", borderRadius:10, border:`1px solid ${C.border}`, fontSize:13, resize:"none", maxHeight:120, outline:"none", fontFamily:"Sora,sans-serif", lineHeight:1.5, color:C.text }}
                onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>e.target.style.borderColor=C.border}/>
              <Btn variant="primary" onClick={sendChat} disabled={chatBusy||!chatInput.trim()}>Send</Btn>
              {chatMsgs.length>0 && <Btn variant="secondary" onClick={()=>setChatMsgs([])}>Clear</Btn>}
            </div>
          </Card>
        )}
      </div>

      {/* Map to Exam Modal */}
      {mapModal && (
        <Modal title="📌 Map Questions to Exam" onClose={() => setMapModal(false)} width={430}>
          <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
            <div style={{ padding:"10px 13px", borderRadius:9, background:C.accentLight, fontSize:12, color:C.accentDark, fontWeight:600 }}>{aiQuestions.length} generated question(s) will be added to the selected exam.</div>
            {exams.length === 0 ? (
              <div style={{ padding:"9px 13px", borderRadius:9, background:"#F8FAFC", fontSize:12, color:C.textMid }}>
                No exams found. Create an exam first under <strong>Exams</strong>, then map questions to it.
              </div>
            ) : (
              <Sel label="Select Exam" value={mapExam} onChange={setMapExam}
                options={[{value:"",label:"— Choose exam —"}, ...exams.map(e=>({value:String(e.id),label:`${e.title}${e.class_name?` (${e.class_name})`:""}`}))]}/>
            )}
            <div style={{ display:"flex", gap:9, justifyContent:"flex-end" }}>
              <Btn variant="secondary" onClick={() => setMapModal(false)}>Cancel</Btn>
              <Btn variant="primary" onClick={handleMapToExam} disabled={!mapExam || mapping}>{mapping ? "Adding…" : "✅ Add to Exam"}</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// FEES & FINANCE  — Overview, Fee Collection, Expenses, Payroll, P&L
// ═══════════════════════════════════════════════════════════════════════════════
const Fees = () => {
  const [tab, setTab]       = useState("overview");
  const [terms, setTerms]   = useState([]);
  const [termId, setTermId] = useState(null);
  const [summary, setSummary]   = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [payroll, setPayroll]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [payFor, setPayFor]     = useState(null);   // invoice row being paid
  const [expOpen, setExpOpen]   = useState(false);
  const [structures, setStructures] = useState([]);
  const [classes, setClasses]   = useState([]);
  const [setupItem, setSetupItem] = useState(null); // {} = new, {..} = edit, null = closed
  const [genOpen, setGenOpen]   = useState(false);
  const [toast, setToast]       = useState("");
  const flash = m => { setToast(m); setTimeout(() => setToast(""), 3000); };
  const now = new Date();

  const loadSummary    = t => getFeeSummary(t).then(r => setSummary(r?.data || null)).catch(() => setSummary(null));
  const loadInvoices   = () => getInvoices().then(r => setInvoices(arrOf(r))).catch(() => setInvoices([]));
  const loadExpenses   = () => getExpenses().then(r => setExpenses(arrOf(r))).catch(() => setExpenses([]));
  const loadPayroll    = () => apiGetPayroll(now.getMonth() + 1, now.getFullYear()).then(r => setPayroll(arrOf(r))).catch(() => setPayroll([]));
  const loadStructures = () => getFeeStructures().then(r => setStructures(arrOf(r))).catch(() => setStructures([]));

  useEffect(() => {
    let dead = false;
    (async () => {
      setLoading(true);
      try {
        const ts = arrOf(await getTerms().catch(() => []));
        if (dead) return;
        setTerms(ts);
        const tid = (ts.find(t => t.is_current) || ts[0])?.id ?? 2;
        setTermId(tid);
        getClasses().then(r => { if (!dead) setClasses(arrOf(r)); }).catch(() => {});
        await Promise.all([loadSummary(tid), loadInvoices(), loadExpenses(), loadPayroll(), loadStructures()]);
      } finally { if (!dead) setLoading(false); }
    })();
    return () => { dead = true; };
  }, []);
  useEffect(() => { if (termId) loadSummary(termId); }, [termId]);

  const s = summary || {};
  const invoiced = Number(s.total_invoiced || 0), collected = Number(s.total_collected || 0);
  const exp = Number(s.total_expenses || 0), pay = Number(s.total_payroll || 0);
  const net = collected - exp - pay;
  const rate = invoiced > 0 ? Math.round(100 * collected / invoiced) : 0;
  const fullName = r => [r.first_name, r.last_name].filter(Boolean).join(" ");
  const EXP_CATS = ["salaries","utilities","maintenance","supplies","events","transport","medical","other"];

  const th = { padding:"10px 14px", textAlign:"left", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase", letterSpacing:".4px" };
  const empty = (icon, msg) => <Card style={{textAlign:"center",padding:"46px 16px"}}><div style={{fontSize:32,marginBottom:10}}>{icon}</div><div style={{fontSize:13,color:C.textMid}}>{msg}</div></Card>;

  return (
    <div className="fi">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
        <Tabs tabs={[{id:"overview",label:"📊 Overview"},{id:"fees",label:"💳 Fee Collection"},{id:"setup",label:"🧾 Fee Setup"},{id:"expenses",label:"💸 Expenses"},{id:"payroll",label:"👥 Payroll"},{id:"pl",label:"📈 P&L"}]} active={tab} onChange={setTab}/>
        {terms.length > 0 && (tab==="overview"||tab==="pl") && (
          <Sel value={termId?String(termId):""} onChange={v=>setTermId(Number(v))}
               options={terms.map(t=>({value:String(t.id),label:t.name+(t.is_current?" (current)":"")}))} style={{width:190}}/>
        )}
      </div>
      <div style={{marginTop:16}}>
        {loading ? <Card style={{textAlign:"center",color:C.textMuted,padding:"44px"}}>Loading finance…</Card> : <>

        {tab==="overview" && (
          <div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:13,marginBottom:16}}>
              <StatCard label="Total Invoiced" value={fmtNaira(invoiced)} color={C.sky} icon="📄"/>
              <StatCard label="Fees Collected"  value={fmtNaira(collected)} sub={`${rate}% collected`} color={C.accent} icon="✅"/>
              <StatCard label="Expenses + Payroll" value={fmtNaira(exp+pay)} color={C.coral} icon="💸"/>
              <StatCard label="Net Cash" value={fmtNaira(net)} color={net>=0?C.accentDark:C.coral} icon="💰"/>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:13}}>
              <Card>
                <div style={{fontSize:13,fontWeight:700,marginBottom:13}}>Collection progress</div>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:12,marginBottom:4}}><span>Collected {fmtNaira(collected)}</span><span style={{color:C.textMid}}>of {fmtNaira(invoiced)}</span></div>
                <div style={{height:8,borderRadius:99,background:C.border}}><div style={{height:8,borderRadius:99,background:C.accent,width:Math.min(100,rate)+"%"}}/></div>
                <div style={{marginTop:16,fontSize:12.5,color:C.textMid,lineHeight:2}}>
                  <div style={{display:"flex",justifyContent:"space-between"}}><span>Outstanding</span><b style={{color:C.coral}}>{fmtNaira(Math.max(0,invoiced-collected))}</b></div>
                  <div style={{display:"flex",justifyContent:"space-between"}}><span>Operating expenses</span><b>{fmtNaira(exp)}</b></div>
                  <div style={{display:"flex",justifyContent:"space-between"}}><span>Payroll (this month)</span><b>{fmtNaira(pay)}</b></div>
                </div>
              </Card>
              <Card>
                <div style={{fontSize:13,fontWeight:700,marginBottom:13}}>Recent expenses</div>
                {expenses.length===0 ? <div style={{fontSize:12.5,color:C.textMuted,padding:"18px 0",textAlign:"center"}}>No expenses recorded yet.</div> :
                  expenses.slice(0,5).map(e=>(
                    <div key={e.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0",borderBottom:`1px solid ${C.border}`}}>
                      <div><div style={{fontSize:12,fontWeight:600}}>{e.description}</div><div style={{fontSize:10,color:C.textMuted}}>{e.expense_date} · {e.category}</div></div>
                      <div style={{textAlign:"right"}}><div style={{fontSize:13,fontWeight:700,color:C.coral}}>-{fmtNaira(e.amount)}</div><Badge color={e.status==="paid"?"green":"amber"} size="sm">{e.status}</Badge></div>
                    </div>
                  ))}
              </Card>
            </div>
          </div>
        )}

        {tab==="fees" && (
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8,marginBottom:13}}>
              <div style={{fontSize:12,color:C.textMid}}>{invoices.length} invoice{invoices.length===1?"":"s"}</div>
              <Btn variant="primary" size="sm" onClick={()=>setGenOpen(true)}>🧾 Generate Invoices</Btn>
            </div>
            {invoices.length===0 ? empty("💳","No invoices yet. Set up fee items under “Fee Setup”, then use “Generate Invoices” to bill a class or a student.") : (
            <Card style={{padding:0,overflowX:"auto"}}>
              <table style={{width:"100%",borderCollapse:"collapse",minWidth:700}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["Student","Class","Term","Total","Paid","Balance","Status",""].map((h,i)=><th key={i} style={th}>{h}</th>)}</tr></thead>
                <tbody>
                  {invoices.map(iv=>(
                    <tr key={iv.id} style={{borderBottom:`1px solid ${C.border}`}}>
                      <td style={{padding:"10px 14px",fontSize:12,fontWeight:600}}>{fullName(iv)}</td>
                      <td style={{padding:"10px 14px",fontSize:12}}>{iv.class_name}</td>
                      <td style={{padding:"10px 14px",fontSize:12,color:C.textMid}}>{iv.term_name}</td>
                      <td style={{padding:"10px 14px",fontSize:12,fontFamily:"monospace"}}>{fmtNaira(iv.total_amount)}</td>
                      <td style={{padding:"10px 14px",fontSize:12,fontFamily:"monospace",color:C.accentDark}}>{fmtNaira(iv.amount_paid)}</td>
                      <td style={{padding:"10px 14px",fontSize:12,fontFamily:"monospace",color:Number(iv.balance)>0?C.coral:C.textMuted}}>{fmtNaira(iv.balance)}</td>
                      <td style={{padding:"10px 14px"}}><Badge color={iv.status==="paid"?"green":iv.status==="partial"?"amber":"red"} size="sm">{iv.status}</Badge></td>
                      <td style={{padding:"10px 14px"}}>{iv.status!=="paid" && <Btn size="sm" variant="secondary" onClick={()=>setPayFor(iv)}>Record</Btn>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            )}
          </div>
        )}

        {tab==="setup" && (
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8,marginBottom:13}}>
              <div style={{fontSize:12,color:C.textMid}}>Define the fees charged each term. Leave the class blank to charge every class. “Generate Invoices” sums the items that apply to each student’s class.</div>
              <Btn variant="primary" size="sm" onClick={()=>setSetupItem({})}>+ Add Fee Item</Btn>
            </div>
            {structures.length===0 ? empty("🧾","No fee items yet. Add one (e.g. “Tuition”, “Exam Fee”) to start billing.") : (
            <Card style={{padding:0,overflowX:"auto"}}>
              <table style={{width:"100%",borderCollapse:"collapse",minWidth:620}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["Fee Item","Type","Term","Applies to","Amount",""].map((h,i)=><th key={i} style={th}>{h}</th>)}</tr></thead>
                <tbody>
                  {structures.map(fsr=>(
                    <tr key={fsr.id} style={{borderBottom:`1px solid ${C.border}`}}>
                      <td style={{padding:"10px 14px",fontSize:13,fontWeight:600}}>{fsr.name}</td>
                      <td style={{padding:"10px 14px"}}><Badge color="gray" size="sm">{fsr.fee_type}</Badge></td>
                      <td style={{padding:"10px 14px",fontSize:12,color:C.textMid}}>{fsr.term_name||`Term ${fsr.term_id}`}</td>
                      <td style={{padding:"10px 14px",fontSize:12}}>{fsr.class_name||"All classes"}</td>
                      <td style={{padding:"10px 14px",fontSize:12,fontFamily:"monospace",fontWeight:700}}>{fmtNaira(fsr.amount)}</td>
                      <td style={{padding:"10px 14px",whiteSpace:"nowrap"}}>
                        <Btn size="sm" variant="ghost" onClick={()=>setSetupItem(fsr)}>Edit</Btn>
                        <Btn size="sm" variant="ghost" onClick={async()=>{ if(!window.confirm(`Delete “${fsr.name}”?`))return; try{ await deleteFeeStructure(fsr.id); flash("Fee item deleted."); loadStructures(); }catch(e){ flash(e?.message||e?.data?.message||"Could not delete."); } }}>Delete</Btn>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            )}
          </div>
        )}

        {tab==="expenses" && (
          <div>
            <div style={{display:"flex",justifyContent:"flex-end",marginBottom:13}}><Btn variant="primary" size="sm" onClick={()=>setExpOpen(true)}>+ Add Expense</Btn></div>
            {expenses.length===0 ? empty("💸","No expenses recorded yet.") : (
            <Card style={{padding:0,overflowX:"auto"}}>
              <table style={{width:"100%",borderCollapse:"collapse",minWidth:620}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["Description","Category","Amount","Date","Status"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
                <tbody>
                  {expenses.map(e=>(
                    <tr key={e.id} style={{borderBottom:`1px solid ${C.border}`}}>
                      <td style={{padding:"10px 14px",fontSize:13,fontWeight:600}}>{e.description}</td>
                      <td style={{padding:"10px 14px"}}><Badge color="gray" size="sm">{e.category}</Badge></td>
                      <td style={{padding:"10px 14px",fontSize:13,fontWeight:700,color:C.coral}}>{fmtNaira(e.amount)}</td>
                      <td style={{padding:"10px 14px",fontSize:12,color:C.textMuted}}>{e.expense_date}</td>
                      <td style={{padding:"10px 14px"}}><Badge color={e.status==="paid"?"green":"amber"} size="sm">{e.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            )}
          </div>
        )}

        {tab==="payroll" && (
          <div>
            <div style={{fontSize:12,color:C.textMid,marginBottom:12}}>Payroll for {now.toLocaleString("en-GB",{month:"long",year:"numeric"})}. Run and manage payroll in the <b>HR Module</b>.</div>
            {payroll.length===0 ? empty("👥","No payroll run for this month yet. Create it in the HR module.") : (
            <Card style={{padding:0,overflowX:"auto"}}>
              <table style={{width:"100%",borderCollapse:"collapse",minWidth:640}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["Staff","Department","Basic","Allowances","Deductions","Net Pay","Status"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
                <tbody>
                  {payroll.map(p=>{ const allw=Number(p.housing||0)+Number(p.transport||0); return (
                    <tr key={p.id} style={{borderBottom:`1px solid ${C.border}`}}>
                      <td style={{padding:"9px 14px",fontSize:12,fontWeight:600}}>{fullName(p)}</td>
                      <td style={{padding:"9px 14px",fontSize:12,color:C.textMid}}>{p.department||p.designation||"—"}</td>
                      <td style={{padding:"9px 14px",fontSize:12,fontFamily:"monospace"}}>{fmtNaira(p.basic)}</td>
                      <td style={{padding:"9px 14px",fontSize:12,fontFamily:"monospace"}}>{fmtNaira(allw)}</td>
                      <td style={{padding:"9px 14px",fontSize:12,fontFamily:"monospace",color:C.coral}}>-{fmtNaira(p.deductions)}</td>
                      <td style={{padding:"9px 14px",fontSize:13,fontWeight:700,color:C.accentDark}}>{fmtNaira(p.net_pay)}</td>
                      <td style={{padding:"9px 14px"}}><Badge color={p.status==="paid"?"green":"amber"} size="sm">{p.status}</Badge></td>
                    </tr>
                  );})}
                </tbody>
              </table>
            </Card>
            )}
          </div>
        )}

        {tab==="pl" && (
          <Card>
            <div style={{fontSize:13,fontWeight:700,marginBottom:16}}>📊 Profit &amp; Loss — {terms.find(t=>String(t.id)===String(termId))?.name || "current term"}</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
              <div>
                <div style={{fontSize:11,fontWeight:700,color:C.accentDark,textTransform:"uppercase",letterSpacing:".5px",marginBottom:10}}>Income</div>
                {[["Fees collected",collected],["Outstanding (invoiced, unpaid)",Math.max(0,invoiced-collected)]].map(([l,v])=>(
                  <div key={l} style={{display:"flex",justifyContent:"space-between",padding:"8px 0",borderBottom:`1px solid ${C.border}`,fontSize:12}}><span>{l}</span><span style={{fontWeight:600,color:C.accentDark}}>{fmtNaira(v)}</span></div>
                ))}
                <div style={{display:"flex",justifyContent:"space-between",padding:"10px 0",fontSize:13,fontWeight:700}}><span>Total collected</span><span style={{color:C.accentDark}}>{fmtNaira(collected)}</span></div>
              </div>
              <div>
                <div style={{fontSize:11,fontWeight:700,color:C.coral,textTransform:"uppercase",letterSpacing:".5px",marginBottom:10}}>Expenses</div>
                {[["Operating expenses",exp],["Payroll (this month)",pay]].map(([l,v])=>(
                  <div key={l} style={{display:"flex",justifyContent:"space-between",padding:"8px 0",borderBottom:`1px solid ${C.border}`,fontSize:12}}><span>{l}</span><span style={{fontWeight:600,color:C.coral}}>{fmtNaira(v)}</span></div>
                ))}
                <div style={{display:"flex",justifyContent:"space-between",padding:"10px 0",fontSize:13,fontWeight:700}}><span>Total expenses</span><span style={{color:C.coral}}>{fmtNaira(exp+pay)}</span></div>
              </div>
            </div>
            <div style={{marginTop:14,padding:"13px 16px",borderRadius:10,background:`linear-gradient(90deg,${net>=0?C.accentLight:C.coralLight} 0%,#fff 100%)`,border:`1px solid ${net>=0?C.accent:C.coral}`,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <span style={{fontSize:13,fontWeight:700}}>NET {net>=0?"SURPLUS":"DEFICIT"}</span>
              <span style={{fontSize:22,fontWeight:700,color:net>=0?C.accentDark:C.coral}}>{fmtNaira(net)}</span>
            </div>
          </Card>
        )}
        </>}
      </div>

      {payFor && <RecordPaymentModal invoice={payFor} onClose={()=>setPayFor(null)} onDone={()=>{setPayFor(null); loadInvoices(); loadSummary(termId);}} flash={flash}/>}
      {expOpen && <AddExpenseModal cats={EXP_CATS} onClose={()=>setExpOpen(false)} onDone={()=>{setExpOpen(false); loadExpenses(); loadSummary(termId);}} flash={flash}/>}
      {setupItem && <FeeItemModal item={setupItem} terms={terms} classes={classes} defaultTermId={termId} onClose={()=>setSetupItem(null)} onDone={()=>{setSetupItem(null); loadStructures();}} flash={flash}/>}
      {genOpen && <GenerateInvoicesModal terms={terms} classes={classes} defaultTermId={termId} onClose={()=>setGenOpen(false)} onDone={()=>{setGenOpen(false); loadInvoices(); loadSummary(termId);}} flash={flash}/>}
      {toast && <div style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600}}>{toast}</div>}
    </div>
  );
};

const RecordPaymentModal = ({ invoice, onClose, onDone, flash }) => {
  const [amount, setAmount] = useState(String(invoice.balance || ""));
  const [method, setMethod] = useState("cash");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) return flash("Enter a valid amount.");
    setSaving(true);
    try { await recordPayment({ invoice_id: invoice.id, amount: amt, method }); flash("Payment recorded."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not record payment."); setSaving(false); }
  };
  return (
    <Modal title="Record Payment" onClose={onClose} width={440}>
      <Card style={{background:"#F8FAFC",padding:"11px 13px",marginBottom:12}}>
        <div style={{fontSize:11,color:C.textMuted}}>Invoice {invoice.invoice_no}</div>
        <div style={{fontSize:13,fontWeight:700}}>{[invoice.first_name,invoice.last_name].filter(Boolean).join(" ")}</div>
        <div style={{fontSize:11,color:C.textMid,marginTop:3}}>Balance: <b style={{color:C.coral}}>{fmtNaira(invoice.balance)}</b></div>
      </Card>
      <div style={{display:"flex",flexDirection:"column",gap:11}}>
        <Input label="Amount" type="number" value={amount} onChange={setAmount}/>
        <Sel label="Method" value={method} onChange={setMethod} options={[{value:"cash",label:"Cash"},{value:"bank_transfer",label:"Bank Transfer"},{value:"online",label:"Online"},{value:"pos",label:"POS"}]}/>
        <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={saving}>{saving?"Saving…":"Record"}</Btn></div>
      </div>
    </Modal>
  );
};

const AddExpenseModal = ({ cats, onClose, onDone, flash }) => {
  const [f, setF] = useState({ description:"", category:"other", amount:"", expense_date:new Date().toISOString().slice(0,10), status:"paid" });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!f.description.trim() || !parseFloat(f.amount)) return flash("Description and amount are required.");
    setSaving(true);
    try { await addExpense({ ...f, amount: parseFloat(f.amount) }); flash("Expense added."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not add expense."); setSaving(false); }
  };
  return (
    <Modal title="Add Expense" onClose={onClose} width={460}>
      <div style={{display:"flex",flexDirection:"column",gap:11}}>
        <Input label="Description" value={f.description} onChange={v=>setF(s=>({...s,description:v}))} placeholder="e.g. Generator fuel"/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
          <Sel label="Category" value={f.category} onChange={v=>setF(s=>({...s,category:v}))} options={cats.map(c=>({value:c,label:c.charAt(0).toUpperCase()+c.slice(1)}))}/>
          <Input label="Amount" type="number" value={f.amount} onChange={v=>setF(s=>({...s,amount:v}))}/>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
          <Input label="Date" type="date" value={f.expense_date} onChange={v=>setF(s=>({...s,expense_date:v}))}/>
          <Sel label="Status" value={f.status} onChange={v=>setF(s=>({...s,status:v}))} options={[{value:"paid",label:"Paid"},{value:"pending",label:"Pending"}]}/>
        </div>
        <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={saving}>{saving?"Saving…":"Add Expense"}</Btn></div>
      </div>
    </Modal>
  );
};

// Create / edit a reusable fee item (fee_structures). class blank = all classes.
const FEE_TYPE_OPTS = ["tuition","exam","hostel","transport","uniform","other"];
const FeeItemModal = ({ item, terms, classes, defaultTermId, onClose, onDone, flash }) => {
  const isEdit = !!(item && item.id);
  const [f, setF] = useState({
    name:     item?.name || "",
    fee_type: item?.fee_type || "tuition",
    term_id:  String(item?.term_id || defaultTermId || (terms[0]?.id ?? "")),
    class_id: item?.class_id ? String(item.class_id) : "",
    amount:   item?.amount != null ? String(item.amount) : "",
  });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!f.name.trim())      return flash("Fee name is required.");
    if (!parseFloat(f.amount)) return flash("Enter a valid amount.");
    if (!f.term_id)          return flash("Select a term.");
    setSaving(true);
    const payload = { name:f.name.trim(), fee_type:f.fee_type, term_id:Number(f.term_id), class_id:f.class_id?Number(f.class_id):null, amount:parseFloat(f.amount) };
    try { if (isEdit) await updateFeeStructure(item.id, payload); else await createFeeStructure(payload); flash(isEdit?"Fee item updated.":"Fee item added."); onDone(); }
    catch (e) { flash(e?.message||e?.data?.message||"Could not save fee item."); setSaving(false); }
  };
  return (
    <Modal title={isEdit?"Edit Fee Item":"Add Fee Item"} onClose={onClose} width={460}>
      <div style={{display:"flex",flexDirection:"column",gap:11}}>
        <Input label="Fee name" value={f.name} onChange={v=>setF(s=>({...s,name:v}))} placeholder="e.g. Tuition Fee"/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
          <Sel label="Type" value={f.fee_type} onChange={v=>setF(s=>({...s,fee_type:v}))} options={FEE_TYPE_OPTS.map(t=>({value:t,label:t.charAt(0).toUpperCase()+t.slice(1)}))}/>
          <Input label="Amount (₦)" type="number" value={f.amount} onChange={v=>setF(s=>({...s,amount:v}))}/>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
          <Sel label="Term" value={f.term_id} onChange={v=>setF(s=>({...s,term_id:v}))} options={terms.map(t=>({value:String(t.id),label:t.name+(t.is_current?" (current)":"")}))}/>
          <Sel label="Applies to" value={f.class_id} onChange={v=>setF(s=>({...s,class_id:v}))} options={[{value:"",label:"All classes"},...classes.map(c=>({value:String(c.id),label:c.name}))]}/>
        </div>
        <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={saving}>{saving?"Saving…":(isEdit?"Save":"Add")}</Btn></div>
      </div>
    </Modal>
  );
};

// Generate invoices for a class, all classes, or one student. Amount defaults to
// the sum of each student's applicable fee items unless an override is given.
const GenerateInvoicesModal = ({ terms, classes, defaultTermId, onClose, onDone, flash }) => {
  const [termId, setTermId]   = useState(String(defaultTermId || terms.find(t=>t.is_current)?.id || terms[0]?.id || ""));
  const [scope, setScope]     = useState("class");
  const [classId, setClassId] = useState(classes[0] ? String(classes[0].id) : "");
  const [studentId, setStudentId] = useState("");
  const [students, setStudents]   = useState([]);
  const [feeTypes, setFeeTypes] = useState([]); // empty = all fee types
  const [amount, setAmount]   = useState("");
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving]   = useState(false);
  const [result, setResult]   = useState(null);

  // Load the class's students when billing a single student.
  useEffect(() => {
    if (scope!=="student" || !classId) { setStudents([]); return; }
    let live=true;
    getStudents({ class_id:Number(classId), per_page:200 })
      .then(r => { if(live){ const l=arrOf(r,"students").map(normStudent); setStudents(l); setStudentId(l[0]?String(l[0].id):""); } })
      .catch(() => { if(live) setStudents([]); });
    return () => { live=false; };
  }, [scope, classId]);

  const generate = async () => {
    if (!termId) return flash("Select a term.");
    if (scope==="class"   && !classId)   return flash("Select a class.");
    if (scope==="student" && !studentId) return flash("Select a student.");
    setSaving(true);
    const payload = { term_id:Number(termId), scope,
      ...(scope==="class"   ? { class_id:Number(classId) } : {}),
      ...(scope==="student" ? { student_id:Number(studentId) } : {}),
      ...(feeTypes.length ? { fee_types:feeTypes } : {}),
      ...(amount!=="" ? { amount:parseFloat(amount) } : {}),
      ...(dueDate ? { due_date:dueDate } : {}) };
    try { const res = await generateInvoices(payload); setResult(res?.data ?? res); }
    catch (e) { flash(e?.message||e?.data?.message||"Could not generate invoices."); setSaving(false); }
  };

  return (
    <Modal title="🧾 Generate Invoices" onClose={onClose} width={460}>
      {result ? (
        <div style={{display:"flex",flexDirection:"column",gap:14}}>
          <div style={{padding:"13px 15px",borderRadius:10,background:C.accentLight,fontSize:13,color:C.accentDark,fontWeight:600}}>
            ✅ Created <strong>{result.created}</strong> invoice{result.created===1?"":"s"}.
            {result.skipped>0 && <> {result.skipped} already invoiced (skipped).</>}
            {result.no_fee>0 && <> {result.no_fee} had no fee set.</>}
          </div>
          <div style={{display:"flex",justifyContent:"flex-end"}}><Btn variant="primary" onClick={onDone}>Done</Btn></div>
        </div>
      ) : (
        <div style={{display:"flex",flexDirection:"column",gap:11}}>
          <Sel label="Term" value={termId} onChange={setTermId} options={terms.map(t=>({value:String(t.id),label:t.name+(t.is_current?" (current)":"")}))}/>
          <Sel label="Bill" value={scope} onChange={setScope} options={[{value:"class",label:"A class"},{value:"all",label:"All classes"},{value:"student",label:"One student"}]}/>
          {scope!=="all" && (
            <Sel label="Class" value={classId} onChange={setClassId} options={classes.length?classes.map(c=>({value:String(c.id),label:c.name})):[{value:"",label:"No classes"}]}/>
          )}
          {scope==="student" && (
            <Sel label="Student" value={studentId} onChange={setStudentId} options={students.length?students.map(s=>({value:String(s.id),label:s.name||s.student_id||s.id})):[{value:"",label:"— no students —"}]}/>
          )}
          <MultiSel label="Fee type — optional" values={feeTypes} onChange={setFeeTypes}
            options={FEE_TYPE_OPTS.map(t=>({value:t,label:t.charAt(0).toUpperCase()+t.slice(1)}))}
            placeholder="All fee types"/>
          <div style={{fontSize:11,color:C.textMuted,marginTop:-6}}>Blank = all fee types. Only fee items of the selected types are summed (ignored when a fixed amount is set below).</div>
          <Input label="Amount per student (₦) — optional" type="number" value={amount} onChange={setAmount} placeholder="Blank = sum of fee items for the class"/>
          <Input label="Due date — optional" type="date" value={dueDate} onChange={setDueDate}/>
          <div style={{fontSize:11,color:C.textMuted}}>Students already invoiced for this term are skipped automatically.</div>
          <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={generate} disabled={saving}>{saving?"Generating…":"Generate"}</Btn></div>
        </div>
      )}
    </Modal>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// HOSTEL MODULE
// ═══════════════════════════════════════════════════════════════════════════════
const Hostel = () => {
  const [tab, setTab]       = useState("blocks");
  const [terms, setTerms]   = useState([]);
  const [termId, setTermId] = useState(null);
  const [blocks, setBlocks] = useState([]);
  const [selBlock, setSelBlock] = useState("");
  const [rooms, setRooms]   = useState([]);
  const [visitors, setVisitors] = useState([]);
  const [students, setStudents] = useState([]);
  const [staff, setStaff]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [blockOpen, setBlockOpen] = useState(false);
  const [roomOpen, setRoomOpen]   = useState(false);
  const [visitorOpen, setVisitorOpen] = useState(false);
  const [assignFor, setAssignFor] = useState(null);   // room obj
  const [toast, setToast]   = useState("");
  const flash = m => { setToast(m); setTimeout(() => setToast(""), 3000); };

  const loadBlocks   = () => getHostels().then(r => setBlocks(arrOf(r))).catch(() => setBlocks([]));
  const loadRooms    = (h, t) => { if (!h) { setRooms([]); return Promise.resolve(); } return getRooms(h, t).then(r => setRooms(arrOf(r))).catch(() => setRooms([])); };
  const loadVisitors = () => getVisitors().then(r => setVisitors(arrOf(r))).catch(() => setVisitors([]));

  useEffect(() => {
    let dead = false;
    (async () => {
      setLoading(true);
      try {
        const ts = arrOf(await getTerms().catch(() => []));
        const tid = (ts.find(t => t.is_current) || ts[0])?.id ?? 2;
        if (dead) return; setTerms(ts); setTermId(tid);
        const bl = arrOf(await getHostels().catch(() => []));
        if (dead) return; setBlocks(bl);
        await loadVisitors();
        setStudents(arrOf(await getStudents({ per_page: 200, sort: "class" }).catch(() => []), "students"));
        setStaff(arrOf(await getStaff().catch(() => [])));
        const first = bl[0]?.id ? String(bl[0].id) : "";
        setSelBlock(first);
        if (first) await loadRooms(first, tid);
      } finally { if (!dead) setLoading(false); }
    })();
    return () => { dead = true; };
  }, []);
  useEffect(() => { if (selBlock && termId) loadRooms(selBlock, termId); }, [selBlock, termId]);

  const totalCap = blocks.reduce((a,b)=>a+Number(b.capacity||0),0);
  const totalOcc = blocks.reduce((a,b)=>a+Number(b.occupied||0),0);
  const studOpts = [{value:"",label:"Select student…"},...students.map(s=>({value:String(s.id),label:`${[s.first_name,s.last_name].filter(Boolean).join(" ")} — ${s.class_name||s.student_id}`}))];
  const matron = b => [b.first_name,b.last_name].filter(Boolean).join(" ") || "—";
  const th = { padding:"10px 13px", textAlign:"left", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase" };

  return (
    <div className="fi">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
        <Tabs tabs={[{id:"blocks",label:"🏠 Blocks"},{id:"rooms",label:"🛏 Rooms"},{id:"visitors",label:"👥 Visitors"}]} active={tab} onChange={setTab}/>
        {terms.length>0 && tab==="rooms" && <Sel value={termId?String(termId):""} onChange={v=>setTermId(Number(v))} options={terms.map(t=>({value:String(t.id),label:t.name+(t.is_current?" (current)":"")}))} style={{width:180}}/>}
      </div>
      <div style={{marginTop:16}}>
        {loading ? <Card style={{textAlign:"center",color:C.textMuted,padding:"44px"}}>Loading hostel…</Card> : <>

        {tab==="blocks" && (
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
              <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:11,flex:1,maxWidth:560}}>
                <StatCard label="Capacity" value={totalCap} color={C.sky} icon="🏠"/>
                <StatCard label="Occupied" value={totalOcc} color={C.accent} icon="🛏"/>
                <StatCard label="Vacant" value={Math.max(0,totalCap-totalOcc)} color={C.amber} icon="🔓"/>
                <StatCard label="Occupancy" value={totalCap?Math.round(100*totalOcc/totalCap)+"%":"—"} color={C.purple} icon="📊"/>
              </div>
              <Btn variant="primary" onClick={()=>setBlockOpen(true)}>+ Add Block</Btn>
            </div>
            {blocks.length===0 ? (
              <Card style={{textAlign:"center",padding:"48px 16px"}}><div style={{fontSize:34,marginBottom:10}}>🏠</div><div style={{fontSize:15,fontWeight:700,marginBottom:6}}>No hostel blocks yet</div><div style={{fontSize:13,color:C.textMid}}>Add a block to start managing rooms and allocations.</div></Card>
            ) : (
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:13}}>
                {blocks.map(b=>{ const pct=b.capacity?Math.round(100*Number(b.occupied||0)/Number(b.capacity)):0; return (
                  <Card key={b.id}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:11}}>
                      <div><div style={{fontSize:14,fontWeight:700}}>{b.name}</div><div style={{fontSize:11,color:C.textMuted}}>Matron: {matron(b)} · {b.gender}</div></div>
                      <Badge color={pct>90?"amber":"green"}>{pct}% Full</Badge>
                    </div>
                    <div style={{display:"flex",gap:16,marginBottom:11}}>
                      {[["Capacity",b.capacity||0],["Occupied",b.occupied||0],["Rooms",b.room_count||0]].map(([l,v])=>(
                        <div key={l} style={{textAlign:"center"}}><div style={{fontSize:17,fontWeight:700}}>{v}</div><div style={{fontSize:9,color:C.textMuted}}>{l}</div></div>
                      ))}
                    </div>
                    <div style={{height:5,borderRadius:99,background:C.border}}><div style={{height:5,borderRadius:99,background:pct>90?C.amber:C.accent,width:pct+"%"}}/></div>
                  </Card>
                );})}
              </div>
            )}
          </div>
        )}

        {tab==="rooms" && (
          <div>
            {blocks.length===0 ? (
              <Card style={{textAlign:"center",padding:"48px 16px"}}><div style={{fontSize:34,marginBottom:10}}>🛏</div><div style={{fontSize:15,fontWeight:700,marginBottom:6}}>Add a block first</div><div style={{fontSize:13,color:C.textMid}}>Rooms belong to a hostel block.</div></Card>
            ) : (<>
              <div style={{display:"flex",gap:9,marginBottom:13,alignItems:"center"}}>
                <Sel value={selBlock} onChange={setSelBlock} options={blocks.map(b=>({value:String(b.id),label:b.name}))} style={{width:200}}/>
                <Btn variant="secondary" size="sm" onClick={()=>setRoomOpen(true)}>+ Add Room</Btn>
              </div>
              {rooms.length===0 ? <Card style={{textAlign:"center",padding:"40px",color:C.textMuted,fontSize:13}}>No rooms in this block yet.</Card> : (
                <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10}}>
                  {rooms.map(r=>{ const occ=Number(r.occupied||0),cap=Number(r.capacity||4); return (
                    <Card key={r.id} style={{padding:"13px 14px"}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:9}}>
                        <span style={{fontSize:12,fontWeight:700}}>Room {r.room_no}</span>
                        <Badge color={occ>=cap?"amber":occ>0?"green":"gray"} size="sm">{occ}/{cap}</Badge>
                      </div>
                      {(r.students||[]).map(st=>(
                        <div key={st.id} style={{display:"flex",alignItems:"center",gap:6,marginBottom:5}}>
                          <Avatar initials={((st.first_name?.[0]||"")+(st.last_name?.[0]||"")).toUpperCase()} size={20} color={C.accent}/>
                          <span style={{fontSize:11,fontWeight:500}}>{st.first_name} {st.last_name?.[0]||""}</span>
                        </div>
                      ))}
                      {occ<cap && <Btn size="sm" variant="ghost" onClick={()=>setAssignFor(r)} style={{marginTop:4,padding:"3px 8px"}}>+ Assign</Btn>}
                    </Card>
                  );})}
                </div>
              )}
            </>)}
          </div>
        )}

        {tab==="visitors" && (
          <div>
            <div style={{display:"flex",justifyContent:"flex-end",marginBottom:13}}><Btn variant="primary" size="sm" onClick={()=>setVisitorOpen(true)}>+ Log Visitor</Btn></div>
            {visitors.length===0 ? <Card style={{textAlign:"center",padding:"48px 16px"}}><div style={{fontSize:34,marginBottom:10}}>👥</div><div style={{fontSize:13,color:C.textMid}}>No visitors logged yet.</div></Card> : (
            <Card style={{padding:0,overflowX:"auto"}}>
              <table style={{width:"100%",borderCollapse:"collapse",minWidth:640}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["Student","Visitor","Relation","Purpose","Time In","Time Out"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
                <tbody>
                  {visitors.map(v=>(
                    <tr key={v.id} style={{borderBottom:`1px solid ${C.border}`}}>
                      <td style={{padding:"10px 13px",fontSize:12,fontWeight:600}}>{v.first_name} {v.last_name}</td>
                      <td style={{padding:"10px 13px",fontSize:12}}>{v.visitor_name}</td>
                      <td style={{padding:"10px 13px"}}><Badge color="blue" size="sm">{v.relation||"—"}</Badge></td>
                      <td style={{padding:"10px 13px",fontSize:12,color:C.textMid}}>{v.purpose||"—"}</td>
                      <td style={{padding:"10px 13px",fontSize:11,color:C.textMuted}}>{v.time_in?new Date(v.time_in).toLocaleString("en-GB"):"—"}</td>
                      <td style={{padding:"10px 13px",fontSize:11,color:C.textMuted}}>{v.time_out?new Date(v.time_out).toLocaleString("en-GB"):"—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            )}
          </div>
        )}
        </>}
      </div>

      {blockOpen && <HostelBlockModal staff={staff} onClose={()=>setBlockOpen(false)} onDone={()=>{setBlockOpen(false); loadBlocks();}} flash={flash}/>}
      {roomOpen && <RoomModal hostelId={selBlock} onClose={()=>setRoomOpen(false)} onDone={()=>{setRoomOpen(false); loadRooms(selBlock,termId); loadBlocks();}} flash={flash}/>}
      {visitorOpen && <LogVisitorModal studOpts={studOpts} onClose={()=>setVisitorOpen(false)} onDone={()=>{setVisitorOpen(false); loadVisitors();}} flash={flash}/>}
      {assignFor && <AssignRoomModal room={assignFor} termId={termId} studOpts={studOpts} onClose={()=>setAssignFor(null)} onDone={()=>{setAssignFor(null); loadRooms(selBlock,termId); loadBlocks();}} flash={flash}/>}
      {toast && <div style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600}}>{toast}</div>}
    </div>
  );
};

const HostelBlockModal = ({ staff, onClose, onDone, flash }) => {
  const [f, setF] = useState({ name:"", gender:"mixed", capacity:"", matron_id:"" });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!f.name.trim()) return flash("Block name is required.");
    setSaving(true);
    try { await createHostel({ name:f.name, gender:f.gender, capacity:parseInt(f.capacity)||0, matron_id:f.matron_id||null }); flash("Block created."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not create block."); setSaving(false); }
  };
  return (
    <Modal title="Add Hostel Block" onClose={onClose} width={460}>
      <div style={{display:"flex",flexDirection:"column",gap:11}}>
        <Input label="Block name" value={f.name} onChange={v=>setF(s=>({...s,name:v}))} placeholder="e.g. Block A (Boys)"/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
          <Sel label="Gender" value={f.gender} onChange={v=>setF(s=>({...s,gender:v}))} options={[{value:"mixed",label:"Mixed"},{value:"male",label:"Boys"},{value:"female",label:"Girls"}]}/>
          <Input label="Capacity" type="number" value={f.capacity} onChange={v=>setF(s=>({...s,capacity:v}))}/>
        </div>
        <Sel label="Matron (optional)" value={f.matron_id} onChange={v=>setF(s=>({...s,matron_id:v}))}
             options={[{value:"",label:"None"},...staff.map(st=>({value:String(st.user_id),label:`${st.first_name} ${st.last_name}`}))]}/>
        <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={saving}>{saving?"Saving…":"Create Block"}</Btn></div>
      </div>
    </Modal>
  );
};

const RoomModal = ({ hostelId, onClose, onDone, flash }) => {
  const [f, setF] = useState({ room_no:"", capacity:"4" });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!f.room_no.trim()) return flash("Room number is required.");
    setSaving(true);
    try { await createRoom({ hostel_id:Number(hostelId), room_no:f.room_no, capacity:parseInt(f.capacity)||4 }); flash("Room added."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not add room."); setSaving(false); }
  };
  return (
    <Modal title="Add Room" onClose={onClose} width={400}>
      <div style={{display:"flex",flexDirection:"column",gap:11}}>
        <Input label="Room number" value={f.room_no} onChange={v=>setF(s=>({...s,room_no:v}))} placeholder="e.g. A-12"/>
        <Input label="Capacity (beds)" type="number" value={f.capacity} onChange={v=>setF(s=>({...s,capacity:v}))}/>
        <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={saving}>{saving?"Saving…":"Add Room"}</Btn></div>
      </div>
    </Modal>
  );
};

const LogVisitorModal = ({ studOpts, onClose, onDone, flash }) => {
  const [f, setF] = useState({ student_id:"", visitor_name:"", relation:"", purpose:"" });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!f.student_id || !f.visitor_name.trim()) return flash("Student and visitor name are required.");
    setSaving(true);
    try { await logVisitor({ student_id:Number(f.student_id), visitor_name:f.visitor_name, relation:f.relation, purpose:f.purpose }); flash("Visitor logged."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not log visitor."); setSaving(false); }
  };
  return (
    <Modal title="Log Visitor" onClose={onClose} width={460}>
      <div style={{display:"flex",flexDirection:"column",gap:11}}>
        <Sel label="Student" value={f.student_id} onChange={v=>setF(s=>({...s,student_id:v}))} options={studOpts}/>
        <Input label="Visitor name" value={f.visitor_name} onChange={v=>setF(s=>({...s,visitor_name:v}))}/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
          <Input label="Relation" value={f.relation} onChange={v=>setF(s=>({...s,relation:v}))} placeholder="Mother, Guardian…"/>
          <Input label="Purpose" value={f.purpose} onChange={v=>setF(s=>({...s,purpose:v}))} placeholder="Welfare visit…"/>
        </div>
        <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={saving}>{saving?"Saving…":"Log Visitor"}</Btn></div>
      </div>
    </Modal>
  );
};

const AssignRoomModal = ({ room, termId, studOpts, onClose, onDone, flash }) => {
  const [sid, setSid] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!sid) return flash("Pick a student.");
    setSaving(true);
    try { await allocateRoom({ room_id:room.id, student_id:Number(sid), term_id:termId }); flash("Student allocated."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not allocate."); setSaving(false); }
  };
  return (
    <Modal title={`Assign to Room ${room.room_no}`} onClose={onClose} width={440}>
      <div style={{display:"flex",flexDirection:"column",gap:11}}>
        <Sel label="Student" value={sid} onChange={setSid} options={studOpts}/>
        <div style={{fontSize:11,color:C.textMuted}}>A student can occupy one room per term; re-assigning moves them.</div>
        <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={saving}>{saving?"Saving…":"Allocate"}</Btn></div>
      </div>
    </Modal>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// INVENTORY
// ═══════════════════════════════════════════════════════════════════════════════
const INV_CATS = [{id:"all",label:"All",icon:"📦"},{id:"stationery",label:"Stationery",icon:"✏️"},{id:"hostel",label:"Hostel",icon:"🏠"},{id:"kitchen",label:"Kitchen",icon:"🍳"},{id:"medical",label:"Medical",icon:"💊"},{id:"maintenance",label:"Maintenance",icon:"🔧"},{id:"other",label:"Other",icon:"📦"}];

const Inventory = () => {
  const [items, setItems]   = useState([]);
  const [cat, setCat]       = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [modal, setModal]   = useState(null);   // {type:'issue'|'restock'|'add', item?}
  const [toast, setToast]   = useState(null);
  const flash = m => { setToast(m); setTimeout(() => setToast(null), 2800); };

  const load = () => { setLoading(true); return getInventory().then(r => setItems(arrOf(r))).catch(() => setItems([])).finally(() => setLoading(false)); };
  useEffect(() => { load(); }, []);

  const filtered = items.filter(i => (cat==="all"||i.category===cat) && (i.name||"").toLowerCase().includes(search.toLowerCase()));
  const statColor = s => s==="ok"?"green":s==="low"?"amber":"red";
  const statLabel = s => s==="ok"?"In Stock":s==="low"?"Low Stock":"Critical";
  const SBar = ({ qty, min }) => {
    const pct = Math.min(100, Math.round(qty/Math.max(qty,min*2||1)*100));
    const col  = qty<=min*.5?C.coral:qty<=min?C.amber:C.accent;
    return <div style={{height:4,borderRadius:99,background:C.border,overflow:"hidden"}}><div style={{height:4,borderRadius:99,background:col,width:pct+"%"}}/></div>;
  };

  const doIssue = async (item, qty, to) => {
    try { await apiIssueItem({ item_id:item.id, qty, issued_to:to }); flash(`✅ Issued ${qty} ${item.unit} of "${item.name}"`); setModal(null); load(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not issue item."); }
  };
  const doRestock = async (item, qty) => {
    try { await apiRestockItem({ item_id:item.id, qty }); flash(`📦 Restocked ${qty} ${item.unit} of "${item.name}"`); setModal(null); load(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not restock."); }
  };

  const IssueForm = ({ item }) => {
    const [qty,setQty]=useState("1"); const [to,setTo]=useState("");
    return (<div style={{display:"flex",flexDirection:"column",gap:12}}>
      <Card style={{background:"#F8FAFC",padding:"11px 13px"}}><div style={{fontSize:11,color:C.textMuted}}>Issuing</div><div style={{fontSize:14,fontWeight:700}}>{item.name}</div><div style={{fontSize:11,color:C.textMid,marginTop:3}}>Available: <strong style={{color:item.qty<=item.min_qty?C.coral:C.accentDark}}>{item.qty} {item.unit}</strong></div></Card>
      <Input label="Quantity" value={qty} onChange={setQty} type="number"/>
      <Input label="Issued To" value={to} onChange={setTo} placeholder="Class, dept, student name…"/>
      <div style={{display:"flex",gap:9,justifyContent:"flex-end"}}><Btn variant="secondary" onClick={()=>setModal(null)}>Cancel</Btn><Btn variant="primary" onClick={()=>doIssue(item,parseInt(qty)||1,to)} disabled={!to||!qty}>✅ Confirm</Btn></div>
    </div>);
  };
  const RestockForm = ({ item }) => {
    const [qty,setQty]=useState("0");
    return (<div style={{display:"flex",flexDirection:"column",gap:12}}>
      <Card style={{background:"#F8FAFC",padding:"11px 13px"}}><div style={{fontSize:11,color:C.textMuted}}>Restocking</div><div style={{fontSize:14,fontWeight:700}}>{item.name}</div><div style={{fontSize:11,color:C.textMid,marginTop:3}}>Current: <strong>{item.qty}</strong> · Min: <strong>{item.min_qty}</strong></div></Card>
      <Input label="Quantity Received" value={qty} onChange={setQty} type="number"/>
      <div style={{padding:"9px 12px",borderRadius:9,background:C.accentLight,fontSize:12,color:C.accentDark}}>New total: <strong>{item.qty+(parseInt(qty)||0)} {item.unit}</strong></div>
      <div style={{display:"flex",gap:9,justifyContent:"flex-end"}}><Btn variant="secondary" onClick={()=>setModal(null)}>Cancel</Btn><Btn variant="primary" onClick={()=>doRestock(item,parseInt(qty)||0)} disabled={!qty||parseInt(qty)<=0}>📦 Confirm</Btn></div>
    </div>);
  };
  const AddForm = () => {
    const [f,setF]=useState({name:"",category:"stationery",unit:"Pcs",qty:"0",min_qty:"0",unit_cost:"0",location:""});
    const [saving,setSaving]=useState(false);
    const save = async () => {
      if (!f.name.trim()) return flash("Item name is required.");
      setSaving(true);
      try { await createItem({ ...f, qty:parseInt(f.qty)||0, min_qty:parseInt(f.min_qty)||0, unit_cost:parseFloat(f.unit_cost)||0 }); flash("Item added."); setModal(null); load(); }
      catch (e) { flash(e?.message || e?.data?.message || "Could not add item."); setSaving(false); }
    };
    return (<div style={{display:"flex",flexDirection:"column",gap:11}}>
      <Input label="Item name" value={f.name} onChange={v=>setF(s=>({...s,name:v}))}/>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
        <Sel label="Category" value={f.category} onChange={v=>setF(s=>({...s,category:v}))} options={INV_CATS.filter(c=>c.id!=="all").map(c=>({value:c.id,label:c.label}))}/>
        <Input label="Unit" value={f.unit} onChange={v=>setF(s=>({...s,unit:v}))} placeholder="Pcs, Box, Ream…"/>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:11}}>
        <Input label="Quantity" type="number" value={f.qty} onChange={v=>setF(s=>({...s,qty:v}))}/>
        <Input label="Min Qty" type="number" value={f.min_qty} onChange={v=>setF(s=>({...s,min_qty:v}))}/>
        <Input label="Unit Cost" type="number" value={f.unit_cost} onChange={v=>setF(s=>({...s,unit_cost:v}))}/>
      </div>
      <Input label="Location" value={f.location} onChange={v=>setF(s=>({...s,location:v}))} placeholder="Store Room A…"/>
      <div style={{display:"flex",gap:9,justifyContent:"flex-end",marginTop:4}}><Btn variant="secondary" onClick={()=>setModal(null)}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={saving}>{saving?"Saving…":"Add Item"}</Btn></div>
    </div>);
  };

  const stockValue = items.reduce((a,i)=>a+(Number(i.qty)*Number(i.unit_cost||0)),0);
  return (
    <div className="fi">
      {toast && <div className="no-print" style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600,borderLeft:`4px solid ${C.accent}`}}>{toast}</div>}
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12,marginBottom:16}}>
        <StatCard label="Total Items" value={items.length} color={C.sky} icon="📦"/>
        <StatCard label="Stock Value" value={fmtNaira(stockValue)} color={C.accent} icon="💰"/>
        <StatCard label="Critical Items" value={items.filter(i=>i.status==="critical").length} color={C.coral} icon="🚨"/>
        <StatCard label="Low Stock" value={items.filter(i=>i.status==="low").length} color={C.amber} icon="⚠️"/>
      </div>
      <div style={{display:"flex",gap:10,marginBottom:13,flexWrap:"wrap",alignItems:"center"}}>
        <Input value={search} onChange={setSearch} placeholder="🔍 Search inventory…" style={{width:210}}/>
        <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
          {INV_CATS.map(c=>(
            <button key={c.id} onClick={()=>setCat(c.id)} style={{padding:"4px 11px",borderRadius:99,border:`1.5px solid ${cat===c.id?C.accent:C.border}`,background:cat===c.id?C.accentLight:"transparent",fontSize:11,fontWeight:cat===c.id?700:500,cursor:"pointer",color:cat===c.id?C.accentDark:C.textMid}}>{c.icon} {c.label}</button>
          ))}
        </div>
        <div style={{marginLeft:"auto"}}><Btn variant="primary" size="sm" onClick={()=>setModal({type:"add"})}>+ Add Item</Btn></div>
      </div>
      <Card style={{padding:0,overflowX:"auto"}}>
        <table style={{width:"100%",borderCollapse:"collapse",minWidth:680}}>
          <thead><tr style={{background:"#F8FAFC",borderBottom:`1px solid ${C.border}`}}>{["Item","Category","Location","Stock","Min","Unit Cost","Status","Actions"].map(h=><th key={h} style={{padding:"10px 12px",textAlign:"left",fontSize:10,fontWeight:700,color:C.textMuted,textTransform:"uppercase",letterSpacing:".4px",whiteSpace:"nowrap"}}>{h}</th>)}</tr></thead>
          <tbody>
            {loading && <tr><td colSpan={8} style={{padding:"36px",textAlign:"center",color:C.textMuted,fontSize:13}}>Loading…</td></tr>}
            {!loading && filtered.length===0 && <tr><td colSpan={8} style={{padding:"44px",textAlign:"center",color:C.textMuted,fontSize:13}}>{items.length===0?"No inventory items yet. Click “Add Item” to start.":"No items match your filter."}</td></tr>}
            {!loading && filtered.map(item=>{ const catObj=INV_CATS.find(c=>c.id===item.category); return (
              <tr key={item.id} style={{borderBottom:`1px solid ${C.border}`}}>
                <td style={{padding:"9px 12px"}}><div style={{fontSize:12,fontWeight:700}}>{item.name}</div><div style={{fontSize:9,color:C.textMuted,fontFamily:"monospace"}}>{item.item_code}</div></td>
                <td style={{padding:"9px 12px",fontSize:12}}>{catObj?.icon} {catObj?.label||item.category}</td>
                <td style={{padding:"9px 12px",fontSize:11,color:C.textMid}}>{item.location||"—"}</td>
                <td style={{padding:"9px 12px",minWidth:100}}>
                  <div style={{fontSize:13,fontWeight:700,color:item.status==="critical"?C.coral:item.status==="low"?C.amber:C.accentDark}}>{item.qty} <span style={{fontSize:10,color:C.textMuted,fontWeight:400}}>{item.unit}</span></div>
                  <div style={{marginTop:3,width:76}}><SBar qty={Number(item.qty)} min={Number(item.min_qty)}/></div>
                </td>
                <td style={{padding:"9px 12px",fontSize:11,color:C.textMid}}>{item.min_qty}</td>
                <td style={{padding:"9px 12px",fontSize:11,fontFamily:"monospace",whiteSpace:"nowrap"}}>{fmtNaira(item.unit_cost)}</td>
                <td style={{padding:"9px 12px"}}><Badge color={statColor(item.status)} size="sm">{statLabel(item.status)}</Badge></td>
                <td style={{padding:"9px 12px"}}>
                  <div style={{display:"flex",gap:5}}>
                    <Btn size="sm" variant="secondary" onClick={()=>setModal({type:"issue",item})}>Issue</Btn>
                    <Btn size="sm" variant="primary" onClick={()=>setModal({type:"restock",item})}>+Stock</Btn>
                  </div>
                </td>
              </tr>
            );})}
          </tbody>
        </table>
        {!loading && items.length>0 && <div style={{padding:"8px 13px",borderTop:`1px solid ${C.border}`,fontSize:11,color:C.textMuted}}>Showing {filtered.length} of {items.length} items · Value: {fmtNaira(filtered.reduce((a,i)=>a+(Number(i.qty)*Number(i.unit_cost||0)),0))}</div>}
      </Card>
      {modal?.type==="issue"   && <Modal title="Issue Item"   onClose={()=>setModal(null)}><IssueForm   item={modal.item}/></Modal>}
      {modal?.type==="restock" && <Modal title="Restock Item" onClose={()=>setModal(null)}><RestockForm item={modal.item}/></Modal>}
      {modal?.type==="add"     && <Modal title="Add Inventory Item" onClose={()=>setModal(null)}><AddForm/></Modal>}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// REMAINING MODULES  — Messaging, Library
// ═══════════════════════════════════════════════════════════════════════════════
const Messaging = () => {
  const [tab, setTab]   = useState("inbox");
  const [data, setData] = useState({ sent:[], received:[] });
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [compose, setCompose] = useState(false);
  const [toast, setToast] = useState("");
  const flash = m => { setToast(m); setTimeout(() => setToast(""), 3000); };

  const load = () => getMessages().then(r => setData(r?.data || { sent:[], received:[] })).catch(() => setData({ sent:[], received:[] }));
  useEffect(() => {
    let dead = false;
    (async () => {
      setLoading(true);
      try { await load(); setStaff(arrOf(await getStaff().catch(() => []))); }
      finally { if (!dead) setLoading(false); }
    })();
    return () => { dead = true; };
  }, []);

  const list = tab==="inbox" ? (data.received||[]) : (data.sent||[]);
  const who = m => tab==="inbox" ? `From ${[m.first_name,m.last_name].filter(Boolean).join(" ")}` : "You";

  return (
    <div className="fi">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
        <Tabs tabs={[{id:"inbox",label:"📥 Inbox"},{id:"sent",label:"📤 Sent"}]} active={tab} onChange={setTab}/>
        <Btn variant="primary" size="sm" onClick={()=>setCompose(true)}>✏️ Compose</Btn>
      </div>
      <div style={{marginTop:16}}>
        {loading ? <Card style={{textAlign:"center",color:C.textMuted,padding:"44px"}}>Loading messages…</Card> :
         list.length===0 ? <Card style={{textAlign:"center",padding:"52px 16px"}}><div style={{fontSize:34,marginBottom:10}}>💬</div><div style={{fontSize:15,fontWeight:700,marginBottom:6}}>{tab==="inbox"?"Your inbox is empty":"No sent messages"}</div><div style={{fontSize:13,color:C.textMid}}>Use Compose to message staff. For parent/guardian broadcasts, use the Communications module.</div></Card> : (
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            {list.map(m=>(
              <Card key={m.id}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
                  <div style={{fontSize:13,fontWeight:700}}>{m.subject||"(no subject)"}</div>
                  <div style={{display:"flex",gap:8,alignItems:"center"}}>
                    <Badge color={m.type==="announcement"?"amber":"blue"} size="sm">{m.type||"direct"}</Badge>
                    {tab==="inbox" && Number(m.is_read)===0 && <Badge color="green" size="sm">New</Badge>}
                  </div>
                </div>
                <div style={{fontSize:12.5,color:C.textMid,marginBottom:8,whiteSpace:"pre-wrap"}}>{m.body}</div>
                <div style={{fontSize:11,color:C.textMuted}}>{who(m)} · {m.created_at?new Date(m.created_at).toLocaleString("en-GB"):""}</div>
              </Card>
            ))}
          </div>
        )}
      </div>
      {compose && <ComposeModal staff={staff} onClose={()=>setCompose(false)} onDone={()=>{setCompose(false); setTab("sent"); load();}} flash={flash}/>}
      {toast && <div style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600}}>{toast}</div>}
    </div>
  );
};

const ComposeModal = ({ staff, onClose, onDone, flash }) => {
  const [subject, setSubject] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [type, setType] = useState("direct");
  const [ids, setIds] = useState([]);
  const [saving, setSaving] = useState(false);
  const toggle = uid => setIds(p => p.includes(uid) ? p.filter(x=>x!==uid) : [...p, uid]);
  const send = async () => {
    if (!bodyText.trim()) return flash("Enter a message.");
    if (ids.length===0) return flash("Pick at least one recipient.");
    setSaving(true);
    try { await sendMessage({ subject, body:bodyText, type, recipient_ids:ids }); flash("Message sent."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not send."); setSaving(false); }
  };
  return (
    <Modal title="Compose Message" onClose={onClose} width={540}>
      <div style={{display:"flex",flexDirection:"column",gap:11}}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 150px",gap:11}}>
          <Input label="Subject" value={subject} onChange={setSubject} placeholder="Optional"/>
          <Sel label="Type" value={type} onChange={setType} options={[{value:"direct",label:"Direct"},{value:"announcement",label:"Announcement"}]}/>
        </div>
        <div>
          <label style={{fontSize:11,fontWeight:700,color:C.textMid,letterSpacing:".4px",textTransform:"uppercase"}}>Message</label>
          <textarea value={bodyText} onChange={e=>setBodyText(e.target.value)} placeholder="Type your message to staff…"
            style={{width:"100%",minHeight:96,marginTop:4,padding:"10px 12px",borderRadius:8,border:`1px solid ${C.border}`,fontSize:13,fontFamily:"inherit",outline:"none",resize:"vertical",boxSizing:"border-box"}}/>
        </div>
        <div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
            <label style={{fontSize:11,fontWeight:700,color:C.textMid,letterSpacing:".4px",textTransform:"uppercase"}}>Recipients ({ids.length})</label>
            <button onClick={()=>setIds(ids.length===staff.length?[]:staff.map(s=>s.user_id))} style={{fontSize:11,color:C.accent,background:"none",border:"none",cursor:"pointer",fontWeight:600}}>{ids.length===staff.length?"Clear all":"Select all staff"}</button>
          </div>
          {staff.length===0 ? <div style={{fontSize:12,color:C.textMuted}}>No staff to message yet.</div> : (
          <div style={{maxHeight:180,overflowY:"auto",border:`1px solid ${C.border}`,borderRadius:8,padding:"6px 4px"}}>
            {staff.map(st=>(
              <label key={st.user_id} style={{display:"flex",alignItems:"center",gap:8,padding:"5px 8px",fontSize:12.5,cursor:"pointer"}}>
                <input type="checkbox" checked={ids.includes(st.user_id)} onChange={()=>toggle(st.user_id)}/>
                {st.first_name} {st.last_name} <span style={{color:C.textMuted,fontSize:11}}>· {st.designation||st.department||"Staff"}</span>
              </label>
            ))}
          </div>
          )}
        </div>
        <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={send} disabled={saving}>{saving?"Sending…":"Send"}</Btn></div>
      </div>
    </Modal>
  );
};

const Library = () => {
  const [tab, setTab]   = useState("catalog");
  const [books, setBooks] = useState([]);
  const [loans, setLoans] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [issueFor, setIssueFor] = useState(null);   // book obj
  const [toast, setToast] = useState("");
  const flash = m => { setToast(m); setTimeout(() => setToast(""), 3000); };

  const loadBooks = () => getBooks().then(r => setBooks(arrOf(r))).catch(() => setBooks([]));
  const loadLoans = () => getLoans().then(r => setLoans(arrOf(r))).catch(() => setLoans([]));
  useEffect(() => {
    let dead = false;
    (async () => {
      setLoading(true);
      try {
        await Promise.all([loadBooks(), loadLoans()]);
        setStudents(arrOf(await getStudents({ per_page:200, sort:"class" }).catch(() => []), "students"));
      } finally { if (!dead) setLoading(false); }
    })();
    return () => { dead = true; };
  }, []);

  const studOpts = [{value:"",label:"Select student…"},...students.map(s=>({value:String(s.id),label:`${[s.first_name,s.last_name].filter(Boolean).join(" ")} — ${s.class_name||s.student_id}`}))];
  const shown = books.filter(b => `${b.title} ${b.author} ${b.isbn}`.toLowerCase().includes(search.toLowerCase()));
  const doReturn = async loan => {
    try { await apiReturnBook(loan.id); flash("Book returned."); loadLoans(); loadBooks(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not return."); }
  };
  const active = loans.filter(l => !l.returned_at);
  const th = { padding:"10px 13px", textAlign:"left", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase" };

  return (
    <div className="fi">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
        <Tabs tabs={[{id:"catalog",label:"📚 Catalog"},{id:"loans",label:"📋 Loans"}]} active={tab} onChange={setTab}/>
        <div style={{display:"flex",gap:9,alignItems:"center"}}>
          {tab==="catalog" && <Input value={search} onChange={setSearch} placeholder="🔍 Title, author, ISBN…" style={{width:230}}/>}
          {tab==="catalog" && <Btn variant="primary" size="sm" onClick={()=>setAddOpen(true)}>+ Add Book</Btn>}
        </div>
      </div>
      <div style={{marginTop:16}}>
        {loading ? <Card style={{textAlign:"center",color:C.textMuted,padding:"44px"}}>Loading library…</Card> : tab==="catalog" ? (
          books.length===0 ? <Card style={{textAlign:"center",padding:"52px 16px"}}><div style={{fontSize:34,marginBottom:10}}>📚</div><div style={{fontSize:15,fontWeight:700,marginBottom:6}}>No books in the catalog yet</div><div style={{fontSize:13,color:C.textMid}}>Click “Add Book” to build your library.</div></Card> : (
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(210px,1fr))",gap:12}}>
            {shown.map(b=>(
              <Card key={b.id} style={{padding:"14px 15px"}}>
                <div style={{width:"100%",height:56,borderRadius:8,background:C.sky+"22",display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,marginBottom:10}}>📗</div>
                <div style={{fontSize:12,fontWeight:700,lineHeight:1.3}}>{b.title}</div>
                <div style={{fontSize:10,color:C.textMuted,marginTop:3}}>{b.author||"—"}</div>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:10}}>
                  <Badge color="gray" size="sm">{b.category||"General"}</Badge>
                  <span style={{fontSize:10,color:C.textMuted}}>{b.available}/{b.total_copies}</span>
                </div>
                <Btn size="sm" variant="secondary" onClick={()=>setIssueFor(b)} disabled={Number(b.available)<1} style={{marginTop:10,width:"100%",justifyContent:"center"}}>{Number(b.available)<1?"All out":"Issue"}</Btn>
              </Card>
            ))}
          </div>
          )
        ) : (
          active.length===0 ? <Card style={{textAlign:"center",padding:"52px 16px"}}><div style={{fontSize:34,marginBottom:10}}>📋</div><div style={{fontSize:13,color:C.textMid}}>No books are currently on loan.</div></Card> : (
          <Card style={{padding:0,overflowX:"auto"}}>
            <table style={{width:"100%",borderCollapse:"collapse",minWidth:640}}>
              <thead><tr style={{background:"#F8FAFC"}}>{["Book","Student","Issued","Due","Status",""].map((h,i)=><th key={i} style={th}>{h}</th>)}</tr></thead>
              <tbody>
                {active.map(l=>{ const overdue=new Date(l.due_date)<new Date(new Date().toDateString()); return (
                  <tr key={l.id} style={{borderBottom:`1px solid ${C.border}`}}>
                    <td style={{padding:"10px 13px",fontSize:12,fontWeight:600}}>{l.title}</td>
                    <td style={{padding:"10px 13px",fontSize:12}}>{l.first_name} {l.last_name}</td>
                    <td style={{padding:"10px 13px",fontSize:11,color:C.textMuted}}>{l.issued_at}</td>
                    <td style={{padding:"10px 13px",fontSize:11,color:overdue?C.coral:C.textMuted}}>{l.due_date}</td>
                    <td style={{padding:"10px 13px"}}><Badge color={overdue?"red":"green"} size="sm">{overdue?"Overdue":"On loan"}</Badge></td>
                    <td style={{padding:"10px 13px"}}><Btn size="sm" variant="secondary" onClick={()=>doReturn(l)}>Return</Btn></td>
                  </tr>
                );})}
              </tbody>
            </table>
          </Card>
          )
        )}
      </div>
      {addOpen && <AddBookModal onClose={()=>setAddOpen(false)} onDone={()=>{setAddOpen(false); loadBooks();}} flash={flash}/>}
      {issueFor && <IssueBookModal book={issueFor} studOpts={studOpts} onClose={()=>setIssueFor(null)} onDone={()=>{setIssueFor(null); loadBooks(); loadLoans();}} flash={flash}/>}
      {toast && <div style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600}}>{toast}</div>}
    </div>
  );
};

const AddBookModal = ({ onClose, onDone, flash }) => {
  const [f, setF] = useState({ title:"", author:"", isbn:"", category:"", total_copies:"1" });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!f.title.trim()) return flash("Book title is required.");
    setSaving(true);
    try { await createBook({ ...f, total_copies:parseInt(f.total_copies)||1 }); flash("Book added."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not add book."); setSaving(false); }
  };
  return (
    <Modal title="Add Book" onClose={onClose} width={480}>
      <div style={{display:"flex",flexDirection:"column",gap:11}}>
        <Input label="Title" value={f.title} onChange={v=>setF(s=>({...s,title:v}))}/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
          <Input label="Author" value={f.author} onChange={v=>setF(s=>({...s,author:v}))}/>
          <Input label="Category" value={f.category} onChange={v=>setF(s=>({...s,category:v}))} placeholder="Mathematics…"/>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
          <Input label="ISBN" value={f.isbn} onChange={v=>setF(s=>({...s,isbn:v}))}/>
          <Input label="Copies" type="number" value={f.total_copies} onChange={v=>setF(s=>({...s,total_copies:v}))}/>
        </div>
        <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={saving}>{saving?"Saving…":"Add Book"}</Btn></div>
      </div>
    </Modal>
  );
};

const IssueBookModal = ({ book, studOpts, onClose, onDone, flash }) => {
  const [sid, setSid] = useState("");
  const [due, setDue] = useState(new Date(Date.now()+14*864e5).toISOString().slice(0,10));
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!sid) return flash("Pick a student.");
    setSaving(true);
    try { await issueBook({ book_id:book.id, student_id:Number(sid), due_date:due }); flash("Book issued."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not issue book."); setSaving(false); }
  };
  return (
    <Modal title={`Issue: ${book.title}`} onClose={onClose} width={440}>
      <div style={{display:"flex",flexDirection:"column",gap:11}}>
        <Sel label="Student" value={sid} onChange={setSid} options={studOpts}/>
        <Input label="Due date" type="date" value={due} onChange={setDue}/>
        <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={saving}>{saving?"Issuing…":"Issue Book"}</Btn></div>
      </div>
    </Modal>
  );
};

// Controlled editor for a teacher's assignments — class-teacher-of (form teacher,
// grants remarks + psychomotor/affective) and teaching pairs (grants grade entry).
const AssignmentFields = ({ classes, subjects, classTeacherOf, setClassTeacherOf, teaching, setTeaching }) => {
  const [tClass, setTClass] = useState("");
  const [tSubs,  setTSubs]  = useState(() => new Set());
  const key = (c,s) => `${c}:${s}`;
  const className = id => classes.find(c => c.id === id)?.name || `#${id}`;
  const subjName  = id => subjects.find(s => s.id === id)?.name || `#${id}`;

  const toggleCT  = id => setClassTeacherOf(p => { const n=new Set(p); n.has(id)?n.delete(id):n.add(id); return n; });
  const toggleSub = id => setTSubs(p => { const n=new Set(p); n.has(id)?n.delete(id):n.add(id); return n; });
  const addTeaching = () => {
    const cid = Number(tClass);
    if (!cid || tSubs.size === 0) return;
    setTeaching(p => {
      const have = new Set(p.map(t => key(t.class_id, t.subject_id)));
      const add = [...tSubs].filter(s => !have.has(key(cid, s))).map(s => ({ class_id:cid, subject_id:s }));
      return [...p, ...add];
    });
    setTSubs(new Set());
  };
  const removeTeaching = (c,s) => setTeaching(p => p.filter(t => !(t.class_id===c && t.subject_id===s)));

  // Group teaching pairs by class for display.
  const byClass = {};
  teaching.forEach(t => { (byClass[t.class_id] = byClass[t.class_id] || []).push(t.subject_id); });

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
      {/* Class teacher of */}
      <div>
        <div style={{ fontSize:11, fontWeight:700, color:C.textMid, letterSpacing:".4px", textTransform:"uppercase", marginBottom:7 }}>Class teacher of</div>
        <div style={{ fontSize:11, color:C.textMuted, marginBottom:8 }}>Grants report-card remarks and psychomotor/affective traits for these classes. A class has one class teacher.</div>
        <div style={{ display:"flex", flexWrap:"wrap", gap:7 }}>
          {classes.length===0 && <span style={{ fontSize:12, color:C.textMuted }}>No classes found.</span>}
          {classes.map(c => {
            const on = classTeacherOf.has(c.id);
            return (
              <button key={c.id} type="button" onClick={() => toggleCT(c.id)}
                style={{ padding:"5px 11px", borderRadius:99, fontSize:12, fontWeight:600, cursor:"pointer",
                  border:`1px solid ${on?C.accent:C.border}`, background:on?C.accent:C.surface, color:on?"#fff":C.textMid }}>
                {on ? "✓ " : ""}{c.name}
              </button>
            );
          })}
        </div>
      </div>
      {/* Teaching assignments */}
      <div>
        <div style={{ fontSize:11, fontWeight:700, color:C.textMid, letterSpacing:".4px", textTransform:"uppercase", marginBottom:7 }}>Teaches (subjects in classes)</div>
        <div style={{ fontSize:11, color:C.textMuted, marginBottom:8 }}>Grants score/result entry for students in these classes for the chosen subjects.</div>
        <div style={{ display:"flex", gap:10, alignItems:"flex-end", flexWrap:"wrap", padding:"10px 12px", border:`1px solid ${C.border}`, borderRadius:9, background:"#F8FAFC" }}>
          <Sel label="Class" value={tClass} onChange={setTClass}
               options={[{value:"",label:"Select class…"}, ...classes.map(c=>({value:String(c.id),label:c.name}))]} style={{ width:170 }}/>
          <div style={{ flex:1, minWidth:220 }}>
            <div style={{ fontSize:11, fontWeight:700, color:C.textMid, letterSpacing:".4px", textTransform:"uppercase", marginBottom:5 }}>Subjects</div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
              {subjects.map(s => {
                const on = tSubs.has(s.id);
                return (
                  <button key={s.id} type="button" onClick={() => toggleSub(s.id)} disabled={!tClass}
                    style={{ padding:"4px 10px", borderRadius:99, fontSize:11, fontWeight:600, cursor:tClass?"pointer":"not-allowed", opacity:tClass?1:.5,
                      border:`1px solid ${on?C.sky:C.border}`, background:on?C.sky:C.surface, color:on?"#fff":C.textMid }}>
                    {on ? "✓ " : ""}{s.name}
                  </button>
                );
              })}
            </div>
          </div>
          <Btn size="sm" variant="secondary" onClick={addTeaching} disabled={!tClass || tSubs.size===0}>+ Add</Btn>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:7, marginTop:10 }}>
          {Object.keys(byClass).length===0 && <div style={{ fontSize:12, color:C.textMuted }}>No teaching assignments yet.</div>}
          {Object.entries(byClass).map(([cid, subs]) => (
            <div key={cid} style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap", padding:"7px 10px", border:`1px solid ${C.border}`, borderRadius:8 }}>
              <span style={{ fontSize:12, fontWeight:700, minWidth:90 }}>{className(Number(cid))}</span>
              {subs.map(sid => (
                <span key={sid} style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"3px 9px", borderRadius:99, background:C.skyLight||"#E0F2FE", color:C.sky, fontSize:11, fontWeight:600 }}>
                  {subjName(sid)}
                  <button type="button" onClick={() => removeTeaching(Number(cid), sid)} style={{ border:"none", background:"none", cursor:"pointer", color:C.sky, fontSize:13, lineHeight:1 }}>×</button>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const AddStaffModal = ({ classes, subjects, onClose, onSaved }) => {
  const empty = { first_name:"", last_name:"", email:"", phone:"", gender:"", department:"", designation:"" };
  const [form,setForm]=useState(empty);
  const [classTeacherOf,setClassTeacherOf]=useState(()=>new Set());
  const [teaching,setTeaching]=useState([]);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState(null);
  const set=k=>v=>setForm(p=>({...p,[k]:v}));

  const submit=async()=>{
    if(!form.first_name.trim()||!form.last_name.trim()){ setError("First and last name are required."); return; }
    if(!form.email.trim()){ setError("Email is required."); return; }
    setSaving(true); setError(null);
    try{
      await createStaff({ ...form, class_teacher_of:[...classTeacherOf], teaching });
      onSaved();
    }catch(err){ setError(err?.message || err?.data?.error || "Failed to create staff."); setSaving(false); }
  };

  return (
    <Modal title="Add Staff" onClose={saving?()=>{}:onClose} width={680}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:16}}>
        <Input label="First Name"  value={form.first_name}  onChange={set("first_name")}  placeholder="e.g. Grace"/>
        <Input label="Last Name"   value={form.last_name}   onChange={set("last_name")}   placeholder="e.g. Bello"/>
        <Input label="Email"       value={form.email}       onChange={set("email")}       placeholder="teacher@school.edu" type="email"/>
        <Input label="Phone"       value={form.phone}       onChange={set("phone")}       placeholder="+234 …"/>
        <Sel   label="Gender"      value={form.gender}      onChange={set("gender")}      options={[{value:"",label:"Select…"},{value:"male",label:"Male"},{value:"female",label:"Female"}]}/>
        <Input label="Department"  value={form.department}  onChange={set("department")}  placeholder="e.g. Sciences"/>
        <Input label="Designation" value={form.designation} onChange={set("designation")} placeholder="e.g. Senior Teacher" style={{gridColumn:"1 / -1"}}/>
      </div>
      <div style={{borderTop:`1px solid ${C.border}`,paddingTop:14}}>
        <AssignmentFields classes={classes} subjects={subjects}
          classTeacherOf={classTeacherOf} setClassTeacherOf={setClassTeacherOf}
          teaching={teaching} setTeaching={setTeaching}/>
      </div>
      {error && <div style={{marginTop:14,padding:"9px 12px",borderRadius:8,background:C.coralLight||"#FEE2E2",color:C.coral,fontSize:12,fontWeight:600}}>{error}</div>}
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:18}}>
        <Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn>
        <Btn variant="primary" onClick={submit} disabled={saving}>{saving?"Saving…":"Create Staff"}</Btn>
      </div>
    </Modal>
  );
};

// Edit a staff member's profile / account (incl. role + password). Assignments
// (class-teacher / subject-teaching) are managed separately via AssignStaffModal.
const EditStaffModal = ({ staff, onClose, onSaved }) => {
  // Prefill immediately from the row already loaded in the list, then enrich
  // from the API (e.g. role, qualification) once it resolves.
  const fromRow = (s = {}) => ({
    first_name:s.first_name||"", last_name:s.last_name||"", email:s.email||"", phone:s.phone||"",
    gender:s.gender||"", role:s.role||"teacher", department:s.department||"", designation:s.designation||"",
    qualification:s.qualification||"", hire_date:(s.hire_date||"").slice(0,10), password:"" });
  const [form,setForm]=useState(()=>fromRow(staff));
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState(null);
  const set=k=>v=>setForm(p=>({...p,[k]:v}));

  useEffect(()=>{
    let cancelled=false;
    getStaffMember(staff.id).then(res=>{
      if(cancelled) return;
      const s=res?.data ?? res ?? {};
      if(!s || typeof s!=="object") return;
      // Only overwrite a field when the API actually has a value for it.
      setForm(p=>({ ...p,
        first_name:s.first_name??p.first_name, last_name:s.last_name??p.last_name, email:s.email??p.email,
        phone:s.phone??p.phone, gender:s.gender??p.gender, role:s.role||p.role,
        department:s.department??p.department, designation:s.designation??p.designation,
        qualification:s.qualification??p.qualification, hire_date:(s.hire_date||p.hire_date||"").slice(0,10) }));
    }).catch(()=>{});
    return ()=>{ cancelled=true; };
  },[staff.id]);

  const submit=async()=>{
    if(!form.first_name.trim()||!form.last_name.trim()){ setError("First and last name are required."); return; }
    if(!form.email.trim()){ setError("Email is required."); return; }
    setSaving(true); setError(null);
    try{
      const payload={...form}; if(!payload.password) delete payload.password;
      await updateStaff(staff.id, payload); onSaved();
    }catch(err){ setError(err?.message || err?.data?.error || err?.data?.message || "Failed to update staff."); setSaving(false); }
  };

  return (
    <Modal title={`Edit Staff · ${staff.name||""}`} onClose={saving?()=>{}:onClose} width={640}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
        <Input label="First Name"  value={form.first_name}  onChange={set("first_name")}  placeholder="e.g. Grace"/>
        <Input label="Last Name"   value={form.last_name}   onChange={set("last_name")}   placeholder="e.g. Bello"/>
        <Input label="Email"       value={form.email}       onChange={set("email")}       placeholder="teacher@school.edu" type="email"/>
        <Input label="Phone"       value={form.phone}       onChange={set("phone")}       placeholder="+234 …"/>
        <Sel   label="Gender"      value={form.gender}      onChange={set("gender")}      options={[{value:"",label:"Select…"},{value:"male",label:"Male"},{value:"female",label:"Female"}]}/>
        <Sel   label="Role"        value={form.role}        onChange={set("role")}        options={[{value:"teacher",label:"Teacher"},{value:"accountant",label:"Accountant"},{value:"school_admin",label:"Admin / Principal"}]}/>
        <Input label="Department"  value={form.department}  onChange={set("department")}  placeholder="e.g. Sciences"/>
        <Input label="Designation" value={form.designation} onChange={set("designation")} placeholder="e.g. Senior Teacher"/>
        <Input label="Qualification" value={form.qualification} onChange={set("qualification")} placeholder="e.g. B.Sc Ed" style={{gridColumn:"1 / -1"}}/>
        <Input label="Hire Date"   value={form.hire_date}   onChange={set("hire_date")}   type="date"/>
        <Input label="Password"    value={form.password}    onChange={set("password")}    type="password" placeholder="Leave blank to keep current"/>
      </div>
      {error && <div style={{marginTop:14,padding:"9px 12px",borderRadius:8,background:C.coralLight||"#FEE2E2",color:C.coral,fontSize:12,fontWeight:600}}>{error}</div>}
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:18}}>
        <Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn>
        <Btn variant="primary" onClick={submit} disabled={saving}>{saving?"Saving…":"Save Changes"}</Btn>
      </div>
    </Modal>
  );
};

const AssignStaffModal = ({ staff, classes, subjects, onClose, onSaved }) => {
  const [classTeacherOf,setClassTeacherOf]=useState(()=>new Set());
  const [teaching,setTeaching]=useState([]);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState(null);

  useEffect(()=>{
    let cancelled=false;
    getStaffAssignments(staff.id)
      .then(res=>{ if(cancelled) return; const d=res?.data ?? res ?? {};
        setClassTeacherOf(new Set((d.class_teacher_of||[]).map(Number)));
        setTeaching((d.teaching||[]).map(t=>({class_id:Number(t.class_id),subject_id:Number(t.subject_id)})));
      })
      .catch(err=>{ if(!cancelled) setError(err?.message || "Failed to load assignments."); })
      .finally(()=>{ if(!cancelled) setLoading(false); });
    return ()=>{ cancelled=true; };
  },[staff.id]);

  const submit=async()=>{
    setSaving(true); setError(null);
    try{ await saveStaffAssignments(staff.id, { class_teacher_of:[...classTeacherOf], teaching }); onSaved(); }
    catch(err){ setError(err?.message || err?.data?.error || "Failed to save assignments."); setSaving(false); }
  };

  return (
    <Modal title={`Assignments · ${staff.name}`} onClose={saving?()=>{}:onClose} width={680}>
      {loading ? (
        <div style={{padding:"30px",textAlign:"center",fontSize:12,color:C.textMuted}}>Loading assignments…</div>
      ) : (
        <>
          <AssignmentFields classes={classes} subjects={subjects}
            classTeacherOf={classTeacherOf} setClassTeacherOf={setClassTeacherOf}
            teaching={teaching} setTeaching={setTeaching}/>
          {error && <div style={{marginTop:14,padding:"9px 12px",borderRadius:8,background:C.coralLight||"#FEE2E2",color:C.coral,fontSize:12,fontWeight:600}}>{error}</div>}
          <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:18}}>
            <Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn>
            <Btn variant="primary" onClick={submit} disabled={saving}>{saving?"Saving…":"💾 Save Assignments"}</Btn>
          </div>
        </>
      )}
    </Modal>
  );
};

const Staff = () => {
  const [staff,setStaff]=useState([]);
  const [classes,setClasses]=useState([]);
  const [subjects,setSubjects]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState(null);
  const [search,setSearch]=useState("");
  const [reloadKey,setReloadKey]=useState(0);
  const [showAdd,setShowAdd]=useState(false);
  const [showImport,setShowImport]=useState(false);
  const [assignFor,setAssignFor]=useState(null);
  const [editStaff,setEditStaff]=useState(null);   // staff being edited
  const [del,setDel]=useState(null);          // staff pending delete
  const [deleting,setDeleting]=useState(false);
  const [toast,setToast]=useState("");
  const flash=msg=>{ setToast(msg); setTimeout(()=>setToast(""),2600); };

  const confirmDelete=async()=>{
    if(!del) return;
    setDeleting(true);
    try{ await deleteStaff(del.id); flash("Staff deleted."); setDel(null); setReloadKey(k=>k+1); }
    catch(err){ flash(err?.message || "Delete failed."); }
    finally{ setDeleting(false); }
  };

  useEffect(()=>{
    getClasses().then(r=>setClasses(arrOf(r).map(c=>({...c,id:Number(c.id)})))).catch(()=>{});
    getSubjects().then(r=>setSubjects(arrOf(r).map(s=>({...s,id:Number(s.id)})))).catch(()=>{});
  },[]);

  useEffect(()=>{
    let cancelled=false;
    setLoading(true); setError(null);
    getStaff()
      .then(res=>{ if(cancelled) return;
        const list=arrOf(res).map(s=>({ ...s, id:Number(s.id),
          name:[s.first_name,s.last_name].filter(Boolean).join(" ").trim() || s.email || "Staff" }));
        setStaff(list);
      })
      .catch(err=>{ if(!cancelled) setError(err?.message || "Failed to load staff."); })
      .finally(()=>{ if(!cancelled) setLoading(false); });
    return ()=>{ cancelled=true; };
  },[reloadKey]);

  const filtered=staff.filter(s=>s.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="fi">
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16, gap:10 }}>
        <Input value={search} onChange={setSearch} placeholder="🔍 Search staff…" style={{ width:240 }}/>
        <div style={{display:"flex",gap:8}}>
          <Btn variant="secondary" onClick={()=>setShowImport(true)}>📥 Import Staff</Btn>
          <Btn variant="primary" onClick={()=>setShowAdd(true)}>+ Add Staff</Btn>
        </div>
      </div>
      {showAdd && <AddStaffModal classes={classes} subjects={subjects}
        onClose={()=>setShowAdd(false)} onSaved={()=>{ setShowAdd(false); flash("Staff created."); setReloadKey(k=>k+1); }}/>}
      {showImport && <ImportStaffModal
        onClose={()=>setShowImport(false)} onImported={()=>{ setShowImport(false); flash("Staff imported."); setReloadKey(k=>k+1); }}/>}
      {assignFor && <AssignStaffModal staff={assignFor} classes={classes} subjects={subjects}
        onClose={()=>setAssignFor(null)} onSaved={()=>{ setAssignFor(null); flash("Assignments saved."); }}/>}
      {editStaff && <EditStaffModal staff={editStaff}
        onClose={()=>setEditStaff(null)} onSaved={()=>{ setEditStaff(null); flash("Staff updated."); setReloadKey(k=>k+1); }}/>}
      {del && (
        <Modal title="Delete staff?" onClose={deleting?()=>{}:()=>setDel(null)} width={440}>
          <div style={{fontSize:13,color:C.textMid,lineHeight:1.6}}>
            You're about to delete <strong>{del.name}</strong>. They will be removed from active staff, and their class‑teacher and subject‑teaching assignments will be released. This cannot be undone from here.
          </div>
          <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:20}}>
            <Btn variant="secondary" onClick={()=>setDel(null)} disabled={deleting}>Cancel</Btn>
            <Btn variant="danger" onClick={confirmDelete} disabled={deleting}>{deleting?"Deleting…":"Delete staff"}</Btn>
          </div>
        </Modal>
      )}
      {toast && <div style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600,boxShadow:"0 8px 28px rgba(0,0,0,.2)",borderLeft:`4px solid ${C.accent}`}}>{toast}</div>}
      {loading ? (
        <Card><div style={{padding:"50px",textAlign:"center",fontSize:12,color:C.textMuted}}>Loading staff…</div></Card>
      ) : error ? (
        <Card><div style={{padding:"30px",textAlign:"center"}}><div style={{fontSize:13,fontWeight:600,color:C.coral,marginBottom:8}}>{error}</div><Btn size="sm" variant="secondary" onClick={()=>setReloadKey(k=>k+1)}>Retry</Btn></div></Card>
      ) : filtered.length===0 ? (
        <Card><div style={{padding:"40px",textAlign:"center",fontSize:12,color:C.textMuted}}>{search?"No staff match your search.":"No staff yet. Add one to get started."}</div></Card>
      ) : (
        <div style={{ display:"grid", gridTemplateColumns:"repeat(2,1fr)", gap:12 }}>
          {filtered.map((s,i) => (
            <Card key={s.id} style={{ display:"flex", gap:12, alignItems:"center" }}>
              <Avatar initials={s.name.split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase()} size={44} color={[C.sky,C.purple,C.accent,C.amber][i%4]}/>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, fontWeight:700 }}>{s.name}</div>
                <div style={{ fontSize:11, color:C.textMuted }}>{[s.designation,s.department].filter(Boolean).join(" · ")||s.staff_id}</div>
              </div>
              <div style={{display:"flex",gap:6,flexShrink:0}}>
                <Btn size="sm" variant="secondary" onClick={()=>setEditStaff(s)}>Edit</Btn>
                <Btn size="sm" variant="secondary" onClick={()=>setAssignFor(s)}>Assign</Btn>
                <Btn size="sm" variant="danger" onClick={()=>setDel(s)}>Delete</Btn>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

// Downscale an uploaded image to a max dimension and return a compact data URL,
// so the school logo stays small enough to store and renders crisply on the PDF.
const fileToLogoDataUrl = (file, max = 260) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error("Could not read the image file."));
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => reject(new Error("That file is not a valid image."));
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      // PNG preserves transparency for typical crest/logo art.
      resolve(canvas.toDataURL("image/png"));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

// Academic sessions (years) + terms. A school needs one before classes/grades can
// be created. Creating a session auto-generates its three terms.
const AcademicSessions = () => {
  const [years, setYears]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm]     = useState({ name:"", start_date:"", end_date:"", is_current:true });
  const [saving, setSaving] = useState(false);
  const [err, setErr]       = useState(null);
  const [msg, setMsg]       = useState(null);

  const reload = () => { setLoading(true); return getAcademicYears().then(r => setYears(arrOf(r))).catch(() => setYears([])).finally(() => setLoading(false)); };
  useEffect(() => { reload(); }, []);

  const set = k => v => setForm(p => ({ ...p, [k]: v }));
  const create = async () => {
    if (!form.name.trim() || !form.start_date || !form.end_date) { setErr("Enter a session name, start date and end date."); return; }
    setSaving(true); setErr(null); setMsg(null);
    try {
      await createAcademicYear({ ...form, name: form.name.trim() });
      setForm({ name:"", start_date:"", end_date:"", is_current:true });
      setMsg("Session created (with its three terms).");
      await reload();
      setTimeout(() => setMsg(null), 3000);
    } catch (e) { setErr(e?.message || e?.error || "Could not create session."); }
    finally { setSaving(false); }
  };
  const makeCurrent = async (y) => {
    try { await setCurrentAcademicYear(y.id); await reload(); }
    catch (e) { setErr(e?.message || "Could not set current session."); }
  };
  // Set the global current TERM — pages like Grades default to it. Also makes the
  // term's parent session current, so header + defaults agree.
  const makeCurrentTerm = async (t) => {
    setErr(null); setMsg(null);
    try { await setCurrentTerm(t.id); setMsg(`"${t.name}" is now the current term.`); await reload(); setTimeout(() => setMsg(null), 3000); }
    catch (e) { setErr(e?.message || e?.error || "Could not set current term."); }
  };

  return (
    <Card>
      <div style={{ fontSize:13, fontWeight:700, marginBottom:4 }}>📅 Academic Sessions</div>
      <div style={{ fontSize:11, color:C.textMuted, marginBottom:14 }}>A school needs a current session before you can add classes or enter results. Creating a session automatically sets up its three terms. The <strong>current term</strong> you set here is what Grades, Broadsheet, Report Cards and other pages default to.</div>

      {/* Existing sessions */}
      <div style={{ border:`1px solid ${C.border}`, borderRadius:9, overflow:"hidden", marginBottom:16 }}>
        <div style={{ background:"#F8FAFC", padding:"8px 12px", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase" }}>Sessions</div>
        {loading ? (
          <div style={{ padding:"18px", textAlign:"center", fontSize:12, color:C.textMuted }}>Loading…</div>
        ) : years.length === 0 ? (
          <div style={{ padding:"18px", textAlign:"center", fontSize:12, color:C.textMuted }}>No academic session yet — create one below.</div>
        ) : years.map(y => (
          <div key={y.id} style={{ padding:"10px 12px", borderTop:`1px solid ${C.border}` }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:10 }}>
              <div style={{ fontSize:13, fontWeight:700 }}>{y.name} {Number(y.is_current)===1 && <Badge color="green" size="sm">Current session</Badge>}</div>
              {Number(y.is_current)!==1 && <Btn size="sm" variant="secondary" onClick={()=>makeCurrent(y)}>Set current session</Btn>}
            </div>
            <div style={{ fontSize:10, color:C.textMuted, marginTop:2 }}>{y.start_date} → {y.end_date}</div>
            {(y.terms||[]).length>0 && (
              <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginTop:8 }}>
                {y.terms.map(t => {
                  const cur = Number(t.is_current)===1;
                  return (
                    <div key={t.id} style={{ display:"flex", alignItems:"center", gap:8, padding:"5px 10px", borderRadius:8, border:`1px solid ${cur?C.accent:C.border}`, background:cur?C.accentLight:"#fff" }}>
                      <span style={{ fontSize:12, fontWeight:600, color:cur?C.accentDark:C.textMid }}>{t.name}</span>
                      {cur ? <Badge color="green" size="sm">Current term</Badge>
                           : <button onClick={()=>makeCurrentTerm(t)} style={{ fontSize:10, fontWeight:700, color:C.accent, background:"none", border:"none", cursor:"pointer", padding:0 }}>Set current</button>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Create session */}
      <div style={{ fontSize:12, fontWeight:700, color:C.textMid, marginBottom:8 }}>Add a session</div>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
        <Input label="Session name" value={form.name} onChange={set("name")} placeholder="e.g. 2025/2026" style={{ gridColumn:"1 / -1" }}/>
        <Input label="Start date" value={form.start_date} onChange={set("start_date")} type="date"/>
        <Input label="End date"   value={form.end_date}   onChange={set("end_date")}   type="date"/>
      </div>
      <label style={{ display:"flex", alignItems:"center", gap:8, marginTop:10, fontSize:12, color:C.textMid, cursor:"pointer" }}>
        <input type="checkbox" checked={form.is_current} onChange={e=>set("is_current")(e.target.checked)} style={{ width:15, height:15 }}/>
        Make this the current session
      </label>

      {err && <div style={{ marginTop:12, padding:"9px 12px", borderRadius:8, background:C.coralLight, color:"#991B1B", fontSize:12, fontWeight:600 }}>{err}</div>}
      {msg && <div style={{ marginTop:12, padding:"9px 12px", borderRadius:8, background:C.accentLight, color:C.accentDark, fontSize:12, fontWeight:600 }}>{msg}</div>}
      <div style={{ marginTop:14 }}>
        <Btn variant="primary" onClick={create} disabled={saving}>{saving ? "Creating…" : "➕ Create Session"}</Btn>
      </div>
    </Card>
  );
};

const Settings = () => {
  const empty = { name:"", code:"", address:"", phone:"", email:"", motto:"", term_system:"term", logo_url:"", cgpa_enabled:0, cgpa_scale:5, cgpa_bands:[], cgpa_classes:[], results_require_fees:0 };
  const [form,    setForm]    = useState(empty);
  const [loading, setLoading] = useState(true);
  const [saving,  setSaving]  = useState(false);
  const [saved,   setSaved]   = useState(false);
  const [error,   setError]   = useState(null);
  const set = k => v => setForm(p => ({ ...p, [k]: v }));
  // CGPA / grade-point grading helpers.
  const bandInput = { padding:"6px 9px", borderRadius:7, border:`1px solid ${C.border}`, fontSize:13, width:"100%", background:C.surface, color:C.text, outline:"none" };
  const defaultBandsFor = scale => { const s=Number(scale)||5; const step=s>=5?1:s/5; const p=i=>Math.max(0,Math.round((s-i*step)*100)/100); const mins=[70,60,50,45,40,0]; return ["A","B","C","D","E","F"].map((g,i)=>({ grade:g, min:mins[i], point:i===5?0:p(i) })); };
  const normSettings = d => { let bands=[]; try { bands = Array.isArray(d?.cgpa_bands) ? d.cgpa_bands : (d?.cgpa_bands ? JSON.parse(d.cgpa_bands) : []); } catch { bands=[]; } const classes = Array.isArray(d?.cgpa_classes) ? d.cgpa_classes.map(c=>({ id:Number(c.id), name:c.name, cgpa_enabled:Number(c.cgpa_enabled)||0 })) : []; return { ...empty, ...(d||{}), cgpa_enabled:Number(d?.cgpa_enabled)||0, cgpa_scale:Number(d?.cgpa_scale)||5, cgpa_bands:bands, cgpa_classes:classes, results_require_fees:Number(d?.results_require_fees)||0 }; };
  const toggleClassCgpa = (id,on) => setForm(p => ({ ...p, cgpa_classes:(p.cgpa_classes||[]).map(c=>c.id===id?{ ...c, cgpa_enabled:on?1:0 }:c) }));
  const setAllClassesCgpa = on => setForm(p => ({ ...p, cgpa_classes:(p.cgpa_classes||[]).map(c=>({ ...c, cgpa_enabled:on?1:0 })) }));
  const setBand = (i,k,v) => setForm(p => { const b=[...(p.cgpa_bands||[])]; b[i]={ ...b[i], [k]: k==="grade"?v:(v===""?"":Number(v)) }; return { ...p, cgpa_bands:b }; });
  const addBand = () => setForm(p => ({ ...p, cgpa_bands:[...(p.cgpa_bands||[]), { grade:"", min:0, point:0 }] }));
  const removeBand = i => setForm(p => ({ ...p, cgpa_bands:(p.cgpa_bands||[]).filter((_,j)=>j!==i) }));
  const applyScale = v => setForm(p => ({ ...p, cgpa_scale:Number(v), cgpa_bands:(p.cgpa_bands&&p.cgpa_bands.length)?p.cgpa_bands:defaultBandsFor(v) }));
  const toggleCgpa = on => setForm(p => ({ ...p, cgpa_enabled:on?1:0, cgpa_bands:(on && !(p.cgpa_bands&&p.cgpa_bands.length))?defaultBandsFor(p.cgpa_scale||5):p.cgpa_bands }));

  useEffect(() => {
    let cancelled = false;
    getSchoolSettings()
      .then(res => { if (!cancelled) setForm(normSettings(res?.data ?? {})); })
      .catch(() => { if (!cancelled) setError("Could not load school settings."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPickLogo = async e => {
    const file = e.target.files?.[0];
    e.target.value = "";               // allow re-selecting the same file later
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setError("Logo image must be under 5MB."); return; }
    try { const logo_url = await fileToLogoDataUrl(file); setForm(p => ({ ...p, logo_url })); setError(null); }
    catch (err) { setError(err.message || "Could not process the image."); }
  };

  const save = async () => {
    setSaving(true); setError(null); setSaved(false);
    try {
      const payload = { ...form, cgpa_classes:(form.cgpa_classes||[]).filter(c=>Number(c.cgpa_enabled)).map(c=>c.id) };
      const res = await updateSchoolSettings(payload);
      setForm(normSettings(res?.data ?? form));
      window.dispatchEvent(new Event('lf-school-updated'));   // refresh sidebar/topbar name + logo
      setSaved(true); setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(err?.message || err?.data?.error || "Failed to save settings.");
    } finally { setSaving(false); }
  };

  return (
    <div style={{ display:"grid", gridTemplateColumns:"180px 1fr", gap:16 }}>
      <div style={{ display:"flex", flexDirection:"column", gap:3 }}>
        {[["🏫","School"],["👤","Profile"],["🔔","Notifications"],["🔒","Security"],["💳","Billing"]].map(([ic,l],i) => (
          <button key={l} style={{ padding:"9px 12px", borderRadius:8, border:"none", background:i===0?C.accentLight:"transparent", color:i===0?C.accentDark:C.textMid, textAlign:"left", fontSize:12, fontWeight:i===0?600:400, cursor:"pointer", display:"flex", alignItems:"center", gap:7 }}><span>{ic}</span>{l}</button>
        ))}
      </div>
      <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
      <Card>
        <div style={{ fontSize:13, fontWeight:700, marginBottom:16 }}>School Information</div>

        {/* School logo — shown at the top of report-card / result PDFs */}
        <div style={{ display:"flex", gap:16, alignItems:"center", marginBottom:18, padding:"14px", border:`1px solid ${C.border}`, borderRadius:10, background:"#F8FAFC" }}>
          <div style={{ width:74, height:74, borderRadius:12, border:`1px dashed ${C.border}`, background:C.surface, display:"flex", alignItems:"center", justifyContent:"center", overflow:"hidden", flexShrink:0 }}>
            {form.logo_url ? <img src={form.logo_url} alt="School logo" style={{ maxWidth:"100%", maxHeight:"100%", objectFit:"contain" }}/> : <span style={{ fontSize:26 }}>🏫</span>}
          </div>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:12, fontWeight:700, color:C.textMid }}>School Logo</div>
            <div style={{ fontSize:11, color:C.textMuted, marginTop:2 }}>PNG or JPG · appears at the top of every report card / result PDF.</div>
            <div style={{ display:"flex", gap:8, marginTop:8 }}>
              <label style={{ display:"inline-flex", alignItems:"center", gap:6, padding:"7px 13px", borderRadius:8, border:`1px solid ${C.border}`, background:C.surface, fontSize:12, fontWeight:600, cursor:"pointer", color:C.text }}>
                ⬆️ {form.logo_url ? "Replace" : "Upload"} Logo
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onPickLogo} style={{ display:"none" }}/>
              </label>
              {form.logo_url && <Btn size="sm" variant="ghost" onClick={() => set("logo_url")("")}>Remove</Btn>}
            </div>
          </div>
        </div>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:13 }}>
          <Input label="School Name"    value={form.name}    onChange={set("name")}    placeholder="e.g. Greenfield Academy"/>
          <Input label="School Code"    value={form.code}    onChange={set("code")}    placeholder="e.g. GFA-001"/>
          <Input label="Address"        value={form.address} onChange={set("address")} placeholder="Street, city" style={{ gridColumn:"1 / -1" }}/>
          <Input label="Phone"          value={form.phone}   onChange={set("phone")}   placeholder="+234 …"/>
          <Input label="Email"          value={form.email}   onChange={set("email")}   placeholder="admin@school.edu.ng" type="email"/>
          <Input label="Motto"          value={form.motto}   onChange={set("motto")}   placeholder="School motto (shown on results)" style={{ gridColumn:"1 / -1" }}/>
          <Sel   label="Academic System" value={form.term_system} onChange={set("term_system")} options={[{value:"term",label:"3-Term System"},{value:"semester",label:"2-Semester System"}]}/>
        </div>

        {error && <div style={{ marginTop:14, padding:"9px 12px", borderRadius:8, background:C.coralLight, color:C.coral, fontSize:12, fontWeight:600 }}>{error}</div>}
        <div style={{ marginTop:16, display:"flex", gap:10, alignItems:"center" }}>
          <Btn onClick={save} variant="primary" disabled={loading || saving}>{saving ? "Saving…" : "💾 Save Changes"}</Btn>
          {loading && <span style={{ fontSize:12, color:C.textMuted }}>Loading…</span>}
          {saved && <span style={{ fontSize:12, color:C.accentDark, fontWeight:600 }}>✅ Saved!</span>}
        </div>
      </Card>
      <Card>
        <div style={{ fontSize:13, fontWeight:700, marginBottom:4 }}>🎓 CGPA / Grade-Point Grading</div>
        <div style={{ fontSize:11, color:C.textMuted, marginBottom:14 }}>Grade results on a points scale you choose, then pick which classes use it. For a ticked class, its report cards and broadsheet show each subject's grade point and the student's term GPA (a simple average of the subject points).</div>
        <label style={{ display:"flex", alignItems:"center", gap:9, fontSize:13, color:C.textMid, cursor:"pointer" }}>
          <input type="checkbox" checked={!!Number(form.cgpa_enabled)} onChange={e=>toggleCgpa(e.target.checked)} style={{ width:16, height:16 }}/>
          Enable CGPA grade-point grading
        </label>
        {!!Number(form.cgpa_enabled) && (
          <div style={{ marginTop:16 }}>
            <div style={{ display:"flex", gap:12, alignItems:"flex-end", flexWrap:"wrap" }}>
              <Sel label="Scale (max grade point)" value={String(form.cgpa_scale)} onChange={applyScale}
                   options={[{value:"4",label:"4.0"},{value:"5",label:"5.0"},{value:"7",label:"7.0"}]} style={{ width:170 }}/>
              <Btn size="sm" variant="secondary" onClick={()=>setForm(p=>({ ...p, cgpa_bands:defaultBandsFor(p.cgpa_scale) }))}>↺ Reset bands to {Number(form.cgpa_scale).toFixed(1)} defaults</Btn>
            </div>
            <div style={{ marginTop:14, border:`1px solid ${C.border}`, borderRadius:9, overflow:"hidden" }}>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr 44px", background:"#F8FAFC", padding:"8px 11px", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase", letterSpacing:".04em" }}>
                <div>Grade</div><div>Min %</div><div>Grade point</div><div></div>
              </div>
              {(form.cgpa_bands||[]).length===0 ? (
                <div style={{ padding:"16px", textAlign:"center", fontSize:12, color:C.textMuted }}>No bands yet — add one or reset to defaults.</div>
              ) : (form.cgpa_bands||[]).map((b,i)=>(
                <div key={i} style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr 44px", gap:8, padding:"8px 11px", borderTop:`1px solid ${C.border}`, alignItems:"center" }}>
                  <input value={b.grade ?? ""} onChange={e=>setBand(i,"grade",e.target.value)} placeholder="A" style={bandInput}/>
                  <input type="number" value={b.min ?? ""} onChange={e=>setBand(i,"min",e.target.value)} placeholder="70" style={bandInput}/>
                  <input type="number" step="0.01" value={b.point ?? ""} onChange={e=>setBand(i,"point",e.target.value)} placeholder="5" style={bandInput}/>
                  <button onClick={()=>removeBand(i)} title="Remove band" style={{ background:"none", border:"none", color:C.coral, fontSize:15, cursor:"pointer" }}>✕</button>
                </div>
              ))}
              <div style={{ padding:"9px 11px", borderTop:`1px solid ${C.border}` }}>
                <Btn size="sm" variant="ghost" onClick={addBand}>+ Add band</Btn>
              </div>
            </div>
            <div style={{ fontSize:11, color:C.textMuted, marginTop:9 }}>A score at or above a band's <b>Min %</b> earns its grade point (bands are read highest-first). Points should not exceed the scale.</div>

            {/* Per-class activation — only ticked classes show the GPA on results. */}
            <div style={{ marginTop:20, paddingTop:16, borderTop:`1px solid ${C.border}` }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", flexWrap:"wrap", gap:8, marginBottom:4 }}>
                <div style={{ fontSize:12, fontWeight:700, color:C.textMid }}>Apply to classes</div>
                {(form.cgpa_classes||[]).length>0 && (
                  <div style={{ display:"flex", gap:6 }}>
                    <Btn size="sm" variant="ghost" onClick={()=>setAllClassesCgpa(true)}>Select all</Btn>
                    <Btn size="sm" variant="ghost" onClick={()=>setAllClassesCgpa(false)}>Clear</Btn>
                  </div>
                )}
              </div>
              <div style={{ fontSize:11, color:C.textMuted, marginBottom:10 }}>Only the classes you tick here will use grade-point grading on their report cards and broadsheet.</div>
              {(form.cgpa_classes||[]).length===0 ? (
                <div style={{ padding:"14px", textAlign:"center", fontSize:12, color:C.textMuted, border:`1px dashed ${C.border}`, borderRadius:9 }}>No classes yet — create classes first, then choose which use CGPA.</div>
              ) : (
                <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(150px, 1fr))", gap:8 }}>
                  {(form.cgpa_classes||[]).map(c=>(
                    <label key={c.id} style={{ display:"flex", alignItems:"center", gap:8, fontSize:12.5, color:C.textMid, cursor:"pointer", padding:"8px 11px", border:`1px solid ${Number(c.cgpa_enabled)?C.accent:C.border}`, borderRadius:8, background:Number(c.cgpa_enabled)?C.accentLight:C.surface }}>
                      <input type="checkbox" checked={!!Number(c.cgpa_enabled)} onChange={e=>toggleClassCgpa(c.id,e.target.checked)} style={{ width:15, height:15 }}/>
                      <span style={{ fontWeight:Number(c.cgpa_enabled)?700:400 }}>{c.name}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        <div style={{ marginTop:16, display:"flex", gap:10, alignItems:"center" }}>
          <Btn onClick={save} variant="primary" disabled={loading || saving}>{saving ? "Saving…" : "💾 Save Grading Settings"}</Btn>
          {saved && <span style={{ fontSize:12, color:C.accentDark, fontWeight:600 }}>✅ Saved!</span>}
        </div>
      </Card>
      <Card>
        <div style={{ fontSize:13, fontWeight:700, marginBottom:4 }}>🔒 Results Access</div>
        <div style={{ fontSize:11, color:C.textMuted, marginBottom:14 }}>Hold back exam results in the student & parent apps until the student clears the current term's school fees. When on, a student with an outstanding balance on the current term's invoice (and their linked parents) can't open results until it's paid. Admin-side report cards are not affected.</div>
        <label style={{ display:"flex", alignItems:"center", gap:9, fontSize:13, color:C.textMid, cursor:"pointer" }}>
          <input type="checkbox" checked={!!Number(form.results_require_fees)} onChange={e=>set("results_require_fees")(e.target.checked?1:0)} style={{ width:16, height:16 }}/>
          Require school fees to be paid before viewing results
        </label>
        <div style={{ marginTop:16, display:"flex", gap:10, alignItems:"center" }}>
          <Btn onClick={save} variant="primary" disabled={loading || saving}>{saving ? "Saving…" : "💾 Save Results Settings"}</Btn>
          {saved && <span style={{ fontSize:12, color:C.accentDark, fontWeight:600 }}>✅ Saved!</span>}
        </div>
      </Card>
      <AcademicSessions/>
      </div>
    </div>
  );
};


// ═══════════════════════════════════════════════════════════════════════════════
// NEW MODULES FROM PROPOSAL GAP ANALYSIS
// ═══════════════════════════════════════════════════════════════════════════════

// Real bulk class promotion. Loads the school's classes + terms, previews each
// student's average for the chosen basis (one term, or the whole session), applies
// the minimum-score threshold live, and moves eligible students on confirm.
const BulkPromoteModal = ({ onClose, onDone }) => {
  const [classes, setClasses]       = useState([]);
  const [terms, setTerms]           = useState([]);
  const [from, setFrom]             = useState("");
  const [to, setTo]                 = useState("");
  const [min, setMin]               = useState("50");
  const [basis, setBasis]           = useState("term");
  const [termId, setTermId]         = useState("");
  const [rows, setRows]             = useState(null);   // preview: [{id,name,average|null}]
  const [loading, setLoading]       = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError]           = useState(null);
  const [done, setDone]             = useState(null);   // {promoted, held_back}

  useEffect(() => {
    getClasses().then(r => { const l = arrOf(r); setClasses(l); if (l[0]) setFrom(String(l[0].id)); if (l[1]) setTo(String(l[1].id)); }).catch(() => {});
    getTerms().then(r => { const l = arrOf(r); setTerms(l); const cur = l.find(t => Number(t.is_current) === 1) || l[l.length - 1]; if (cur) setTermId(String(cur.id)); }).catch(() => {});
  }, []);

  // Re-preview whenever the source class / basis / term changes.
  useEffect(() => {
    if (!from) { setRows(null); return; }
    let live = true; setLoading(true); setError(null);
    getPromotionPreview(Number(from), basis, basis === "term" && termId ? Number(termId) : undefined)
      .then(r => { if (live) setRows(arrOf(r, "students")); })
      .catch(e => { if (live) { setRows([]); setError(e?.message || e?.error || "Could not load class scores."); } })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [from, basis, termId]);

  const minN     = Number(min) || 0;
  const eligible = (rows || []).filter(s => Number(s.average ?? 0) >= minN);
  const heldBack = (rows || []).length - eligible.length;
  const clsName  = id => (classes.find(c => String(c.id) === String(id)) || {}).name || "the target class";

  const confirm = async () => {
    setError(null);
    if (!from || !to) { setError("Choose both a source and a target class."); return; }
    if (String(from) === String(to)) { setError("The target class must be different from the source class."); return; }
    setSubmitting(true);
    try {
      const res = await bulkPromote({ from_class_id: Number(from), to_class_id: Number(to), min_score: minN, basis, term_id: basis === "term" && termId ? Number(termId) : undefined });
      const d = res?.data ?? res;
      setDone({ promoted: d.promoted ?? eligible.length, held_back: d.held_back ?? heldBack });
      onDone?.();
    } catch (e) {
      setError(e?.message || e?.error || "Promotion failed.");
    } finally { setSubmitting(false); }
  };

  return (
    <Modal title="🎓 Bulk Class Promotion" onClose={onClose} width={480}>
      {done ? (
        <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
          <div style={{ padding:"14px", borderRadius:10, background:C.accentLight, fontSize:13, color:C.accentDark, fontWeight:600 }}>
            ✅ Promoted <strong>{done.promoted}</strong> student{done.promoted === 1 ? "" : "s"} to {clsName(to)}. <strong>{done.held_back}</strong> held back.
          </div>
          <div style={{ display:"flex", justifyContent:"flex-end" }}><Btn variant="primary" onClick={onClose}>Done</Btn></div>
        </div>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
          <div style={{ padding:"11px 14px", borderRadius:10, background:C.amberLight, fontSize:12, color:"#92400E", fontWeight:600 }}>⚠️ This moves every eligible student from the source class into the target class. Students below the minimum stay where they are.</div>
          <Sel label="From Class" value={from} onChange={setFrom} options={classes.map(c => ({ value:String(c.id), label:c.name }))}/>
          <Sel label="To Class"   value={to}   onChange={setTo}   options={classes.map(c => ({ value:String(c.id), label:c.name }))}/>
          <Sel label="Eligibility based on" value={basis} onChange={setBasis} options={[{ value:"term", label:"A single term's average" }, { value:"session", label:"Whole session (average of all terms)" }]}/>
          {basis === "term" && <Sel label="Term" value={termId} onChange={setTermId} options={terms.map(t => ({ value:String(t.id), label:(t.name || ("Term " + t.id)) + (Number(t.is_current) === 1 ? " (current)" : "") }))}/>}
          <Input label="Minimum Average Score for Promotion (%)" value={min} onChange={setMin} type="number"/>
          <div style={{ padding:"11px 14px", borderRadius:10, background:C.accentLight, fontSize:12, color:C.accentDark }}>
            {loading ? "Calculating eligibility…"
              : rows ? <>✅ <strong>{eligible.length} student{eligible.length === 1 ? "" : "s"}</strong> eligible for promotion · <strong>{heldBack} student{heldBack === 1 ? "" : "s"}</strong> will be held back</>
              : "Select a source class to see eligibility."}
          </div>
          {error && <div style={{ padding:"9px 12px", borderRadius:8, background:C.coralLight, color:C.coral, fontSize:12, fontWeight:600 }}>{error}</div>}
          <div style={{ display:"flex", gap:9, justifyContent:"flex-end" }}>
            <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
            <Btn variant="primary" disabled={submitting || loading || !from || !to || String(from) === String(to) || eligible.length === 0} onClick={confirm}>{submitting ? "Promoting…" : `🎓 Promote ${eligible.length} student${eligible.length === 1 ? "" : "s"}`}</Btn>
          </div>
        </div>
      )}
    </Modal>
  );
};

const StudentExtras = () => {
  const [tab, setTab] = useState("docs");
  const [incidentModal, setIncidentModal] = useState(false);
  const [promoteModal, setPromoteModal] = useState(false);
  const [incident, setIncident] = useState({ student:"", type:"", description:"", action:"", date:"" });

  const docs = [
    { name:"Birth Certificate",    student:"Amara Okonkwo",  uploaded:"2026-01-10", size:"1.2MB", status:"Verified" },
    { name:"Passport Photograph",  student:"Amara Okonkwo",  uploaded:"2026-01-10", size:"340KB", status:"Verified" },
    { name:"Previous School Result",student:"Kofi Mensah",   uploaded:"2026-02-05", size:"2.1MB", status:"Pending"  },
    { name:"Medical Certificate",  student:"Fatima Al-Hassan",uploaded:"2026-01-20",size:"890KB", status:"Verified" },
  ];
  const incidents = [
    { id:"INC001", student:"David Nwachukwu", type:"Misconduct",    date:"2026-05-10", action:"Warning issued",    status:"Resolved" },
    { id:"INC002", student:"Kofi Mensah",     type:"Late Coming",   date:"2026-05-14", action:"Parent notified",   status:"Open"     },
    { id:"INC003", student:"Amara Okonkwo",   type:"Dress Code",    date:"2026-04-28", action:"Counselling",       status:"Resolved" },
  ];

  return (
    <div className="fi">
      <Tabs tabs={[{id:"docs",label:"📄 Documents"},{id:"discipline",label:"⚠️ Disciplinary Records"},{id:"promote",label:"🎓 Promotion & Transfer"}]} active={tab} onChange={setTab}/>
      <div style={{marginTop:16}}>

        {/* ── DOCUMENTS ── */}
        {tab==="docs" && (
          <div>
            <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginBottom:14}}>
              <Btn variant="primary" size="sm">📎 Upload Document</Btn>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:12}}>
              {docs.map((d,i)=>(
                <Card key={i} style={{display:"flex",gap:13,alignItems:"center"}}>
                  <div style={{width:44,height:44,borderRadius:10,background:C.skyLight,border:`1px solid ${C.sky}33`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,flexShrink:0}}>📄</div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:13,fontWeight:700}}>{d.name}</div>
                    <div style={{fontSize:11,color:C.textMuted,marginTop:2}}>{d.student} · {d.size} · {d.uploaded}</div>
                  </div>
                  <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:6}}>
                    <Badge color={d.status==="Verified"?"green":"amber"} size="sm">{d.status}</Badge>
                    <div style={{display:"flex",gap:5}}>
                      <Btn size="sm" variant="ghost">👁</Btn>
                      <Btn size="sm" variant="ghost">⬇️</Btn>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
            {/* Upload area */}
            <div style={{marginTop:14,border:`2px dashed ${C.border}`,borderRadius:12,padding:"28px",textAlign:"center",background:"#F8FAFC"}}>
              <div style={{fontSize:28,marginBottom:8}}>📁</div>
              <div style={{fontSize:13,fontWeight:600,color:C.textMid}}>Drag & drop files here or click to browse</div>
              <div style={{fontSize:11,color:C.textMuted,marginTop:4}}>Supports PDF, JPG, PNG, DOC — Max 10MB per file</div>
              <Btn variant="secondary" size="sm" style={{marginTop:12}}>Browse Files</Btn>
            </div>
          </div>
        )}

        {/* ── DISCIPLINARY ── */}
        {tab==="discipline" && (
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
              <div style={{display:"flex",gap:12}}>
                <StatCard label="Total Incidents" value={incidents.length} color={C.amber} icon="⚠️"/>
                <StatCard label="Open Cases"      value={incidents.filter(i=>i.status==="Open").length} color={C.coral} icon="🔴"/>
                <StatCard label="Resolved"        value={incidents.filter(i=>i.status==="Resolved").length} color={C.accent} icon="✅"/>
              </div>
              <Btn variant="primary" onClick={()=>setIncidentModal(true)}>+ Log Incident</Btn>
            </div>
            <Card style={{padding:0}}>
              <table style={{width:"100%",borderCollapse:"collapse"}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["ID","Student","Incident Type","Date","Action Taken","Status"].map(h=><th key={h} style={{padding:"10px 14px",textAlign:"left",fontSize:10,fontWeight:700,color:C.textMuted,textTransform:"uppercase"}}>{h}</th>)}</tr></thead>
                <tbody>
                  {incidents.map(inc=>(
                    <tr key={inc.id} style={{borderBottom:`1px solid ${C.border}`}} onMouseEnter={e=>e.currentTarget.style.background="#F8FAFC"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                      <td style={{padding:"10px 14px",fontSize:11,color:C.textMuted,fontFamily:"monospace"}}>{inc.id}</td>
                      <td style={{padding:"10px 14px",fontSize:13,fontWeight:600}}>{inc.student}</td>
                      <td style={{padding:"10px 14px"}}><Badge color={inc.type==="Misconduct"?"red":inc.type==="Late Coming"?"amber":"orange"} size="sm">{inc.type}</Badge></td>
                      <td style={{padding:"10px 14px",fontSize:12,color:C.textMuted}}>{inc.date}</td>
                      <td style={{padding:"10px 14px",fontSize:12,color:C.textMid}}>{inc.action}</td>
                      <td style={{padding:"10px 14px"}}><Badge color={inc.status==="Resolved"?"green":"amber"} size="sm">{inc.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        )}

        {/* ── PROMOTION & TRANSFER ── */}
        {tab==="promote" && (
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
              <div style={{fontSize:13,color:C.textMid}}>Promote or transfer students at end of term/year</div>
              <div style={{display:"flex",gap:9}}>
                <Btn variant="secondary">↗ Transfer Student</Btn>
                <Btn variant="primary" onClick={()=>setPromoteModal(true)}>🎓 Bulk Promote</Btn>
              </div>
            </div>
            <Card style={{padding:0}}>
              <table style={{width:"100%",borderCollapse:"collapse"}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["Student","Current Class","Target Class","Average Score","Eligible","Action"].map(h=><th key={h} style={{padding:"10px 14px",textAlign:"left",fontSize:10,fontWeight:700,color:C.textMuted,textTransform:"uppercase"}}>{h}</th>)}</tr></thead>
                <tbody>
                  {STUDENTS.map((s,i)=>{
                    const avg=58+i*7; const eligible=avg>=50;
                    const currentIdx=CLASSES.indexOf(s.class);
                    const nextClass=currentIdx>=0&&currentIdx<CLASSES.length-1?CLASSES[currentIdx+1]:"Final Year";
                    return(
                      <tr key={s.id} style={{borderBottom:`1px solid ${C.border}`}} onMouseEnter={e=>e.currentTarget.style.background="#F8FAFC"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                        <td style={{padding:"10px 14px"}}><div style={{display:"flex",alignItems:"center",gap:8}}><Avatar initials={s.avatar} size={26} color={C.accent}/><span style={{fontSize:12,fontWeight:600}}>{s.name}</span></div></td>
                        <td style={{padding:"10px 14px",fontSize:12}}>{s.class}</td>
                        <td style={{padding:"10px 14px",fontSize:12,color:C.textMid}}>{nextClass}</td>
                        <td style={{padding:"10px 14px",fontSize:13,fontWeight:700,color:eligible?C.accentDark:C.coral}}>{avg}%</td>
                        <td style={{padding:"10px 14px"}}><Badge color={eligible?"green":"red"} size="sm">{eligible?"Yes":"No"}</Badge></td>
                        <td style={{padding:"10px 14px"}}><div style={{display:"flex",gap:6}}><Btn size="sm" variant={eligible?"primary":"secondary"} disabled={!eligible}>Promote</Btn><Btn size="sm" variant="ghost">Transfer</Btn></div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          </div>
        )}
      </div>

      {incidentModal&&<Modal title="Log Disciplinary Incident" onClose={()=>setIncidentModal(false)} width={500}>
        <div style={{display:"flex",flexDirection:"column",gap:12}}>
          <Sel label="Student" value={incident.student} onChange={v=>setIncident(p=>({...p,student:v}))} options={[{value:"",label:"Select student"},...STUDENTS.map(s=>({value:s.id,label:s.name}))]}/>
          <Sel label="Incident Type" value={incident.type} onChange={v=>setIncident(p=>({...p,type:v}))} options={["","Misconduct","Late Coming","Dress Code Violation","Fighting","Truancy","Exam Malpractice","Other"].map(t=>({value:t,label:t||"Select type"}))}/>
          <Input label="Date" value={incident.date} onChange={v=>setIncident(p=>({...p,date:v}))} type="date"/>
          <div><label style={{fontSize:11,fontWeight:700,color:C.textMid,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>Description</label><textarea value={incident.description} onChange={e=>setIncident(p=>({...p,description:e.target.value}))} placeholder="Describe the incident in detail…" style={{width:"100%",padding:"8px 11px",borderRadius:8,border:`1px solid ${C.border}`,fontSize:13,minHeight:80,resize:"none",outline:"none",fontFamily:"Sora,sans-serif"}} onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>e.target.style.borderColor=C.border}/></div>
          <Input label="Action Taken" value={incident.action} onChange={v=>setIncident(p=>({...p,action:v}))} placeholder="e.g. Warning issued, Parent notified, Suspension…"/>
          <div style={{display:"flex",gap:9,justifyContent:"flex-end"}}><Btn variant="secondary" onClick={()=>setIncidentModal(false)}>Cancel</Btn><Btn variant="primary" onClick={()=>setIncidentModal(false)}>💾 Save Incident</Btn></div>
        </div>
      </Modal>}

      {promoteModal && <BulkPromoteModal onClose={() => setPromoteModal(false)} />}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// 2. ONLINE ADMISSION & ENROLLMENT
// ═══════════════════════════════════════════════════════════════════════════════
const Admissions = () => {
  const [tab, setTab] = useState("applications");
  const [viewApp, setViewApp] = useState(null);

  const applications = [
    {id:"ADM001",name:"Tunde Bakare",   dob:"2013-04-12",applyClass:"JSS 1A",guardian:"Mr. Bakare",    phone:"08011234567",date:"2026-05-10",status:"Pending",  docs:true},
    {id:"ADM002",name:"Ngozi Eze",      dob:"2012-09-03",applyClass:"JSS 2A",guardian:"Mrs. Eze",      phone:"08022345678",date:"2026-05-08",status:"Approved", docs:true},
    {id:"ADM003",name:"Emeka Okafor",   dob:"2011-01-22",applyClass:"JSS 3B",guardian:"Mr. Okafor",    phone:"08033456789",date:"2026-05-06",status:"Rejected", docs:false},
    {id:"ADM004",name:"Halima Usman",   dob:"2013-07-30",applyClass:"JSS 1B",guardian:"Dr. Usman",     phone:"08044567890",date:"2026-05-14",status:"Pending",  docs:true},
    {id:"ADM005",name:"Chukwuemeka Ibe",dob:"2012-11-15",applyClass:"SSS 1A",guardian:"Chief Ibe",     phone:"08055678901",date:"2026-05-12",status:"Interview", docs:true},
  ];

  const statusColor = s => ({Pending:"amber",Approved:"green",Rejected:"red",Interview:"blue"})[s]||"gray";

  return (
    <div className="fi">
      <Tabs tabs={[{id:"applications",label:"📋 Applications"},{id:"form",label:"📝 Admission Form"},{id:"settings",label:"⚙️ Settings"}]} active={tab} onChange={setTab}/>
      <div style={{marginTop:16}}>

        {tab==="applications" && (
          <div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12,marginBottom:16}}>
              {[["Total Applied",applications.length,C.sky,"📋"],["Approved",applications.filter(a=>a.status==="Approved").length,C.accent,"✅"],["Pending",applications.filter(a=>a.status==="Pending").length,C.amber,"⏳"],["Rejected",applications.filter(a=>a.status==="Rejected").length,C.coral,"❌"]].map(([l,v,c,ic])=>(
                <div key={l} style={{padding:"13px 16px",borderRadius:12,background:c+"14",border:`1px solid ${c}28`}}><div style={{fontSize:20,marginBottom:4}}>{ic}</div><div style={{fontSize:22,fontWeight:700,color:c}}>{v}</div><div style={{fontSize:11,color:C.textMuted}}>{l}</div></div>
              ))}
            </div>
            <Card style={{padding:0}}>
              <table style={{width:"100%",borderCollapse:"collapse"}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["Applicant","Class Applied","Guardian","Phone","Date","Docs","Status","Action"].map(h=><th key={h} style={{padding:"10px 13px",textAlign:"left",fontSize:10,fontWeight:700,color:C.textMuted,textTransform:"uppercase"}}>{h}</th>)}</tr></thead>
                <tbody>
                  {applications.map(a=>(
                    <tr key={a.id} style={{borderBottom:`1px solid ${C.border}`}} onMouseEnter={e=>e.currentTarget.style.background="#F8FAFC"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                      <td style={{padding:"10px 13px"}}><div style={{fontSize:13,fontWeight:700}}>{a.name}</div><div style={{fontSize:10,color:C.textMuted}}>DOB: {a.dob}</div></td>
                      <td style={{padding:"10px 13px",fontSize:12}}>{a.applyClass}</td>
                      <td style={{padding:"10px 13px",fontSize:12}}>{a.guardian}</td>
                      <td style={{padding:"10px 13px",fontSize:12,color:C.textMid}}>{a.phone}</td>
                      <td style={{padding:"10px 13px",fontSize:11,color:C.textMuted}}>{a.date}</td>
                      <td style={{padding:"10px 13px"}}><Badge color={a.docs?"green":"red"} size="sm">{a.docs?"Complete":"Missing"}</Badge></td>
                      <td style={{padding:"10px 13px"}}><Badge color={statusColor(a.status)} size="sm">{a.status}</Badge></td>
                      <td style={{padding:"10px 13px"}}>
                        <div style={{display:"flex",gap:5}}>
                          <Btn size="sm" variant="secondary" onClick={()=>setViewApp(a)}>View</Btn>
                          {a.status==="Pending"&&<><Btn size="sm" variant="primary">✅</Btn><Btn size="sm" variant="danger">✗</Btn></>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        )}

        {tab==="form" && (
          <div style={{display:"grid",gridTemplateColumns:"1fr 360px",gap:16}}>
            <Card>
              <div style={{fontSize:13,fontWeight:700,marginBottom:16}}>📝 New Student Admission Form</div>
              <div style={{display:"flex",flexDirection:"column",gap:13}}>
                <div style={{fontSize:12,fontWeight:700,color:C.textMid,textTransform:"uppercase",letterSpacing:".5px",paddingBottom:6,borderBottom:`1px solid ${C.border}`}}>Student Information</div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
                  <Input label="First Name"   value="" onChange={()=>{}} placeholder="e.g. Amara"/>
                  <Input label="Last Name"    value="" onChange={()=>{}} placeholder="e.g. Okonkwo"/>
                  <Input label="Date of Birth" value="" onChange={()=>{}} type="date"/>
                  <Sel   label="Gender" value="female" onChange={()=>{}} options={[{value:"female",label:"Female"},{value:"male",label:"Male"}]}/>
                  <Sel   label="Class Applying For" value="JSS 1A" onChange={()=>{}} options={CLASSES.map(c=>({value:c,label:c}))}/>
                  <Input label="Previous School" value="" onChange={()=>{}} placeholder="Name of last school"/>
                </div>
                <div style={{fontSize:12,fontWeight:700,color:C.textMid,textTransform:"uppercase",letterSpacing:".5px",paddingBottom:6,borderBottom:`1px solid ${C.border}`,marginTop:6}}>Parent / Guardian Information</div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
                  <Input label="Guardian Full Name" value="" onChange={()=>{}} placeholder="Full name"/>
                  <Input label="Relationship"       value="" onChange={()=>{}} placeholder="e.g. Father, Mother"/>
                  <Input label="Phone Number"       value="" onChange={()=>{}} placeholder="+234 800 000 0000"/>
                  <Input label="Email Address"      value="" onChange={()=>{}} type="email" placeholder="email@example.com"/>
                  <Input label="Home Address" value="" onChange={()=>{}} placeholder="Full residential address" style={{gridColumn:"1/-1"}}/>
                </div>
                <div style={{fontSize:12,fontWeight:700,color:C.textMid,textTransform:"uppercase",letterSpacing:".5px",paddingBottom:6,borderBottom:`1px solid ${C.border}`,marginTop:6}}>Documents Upload</div>
                {["Birth Certificate","Passport Photograph","Last School Result","Medical Certificate"].map(doc=>(
                  <div key={doc} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 12px",borderRadius:9,border:`1px solid ${C.border}`,background:"#F8FAFC"}}>
                    <div style={{display:"flex",alignItems:"center",gap:8}}><span style={{fontSize:16}}>📄</span><span style={{fontSize:12,fontWeight:500}}>{doc}</span></div>
                    <Btn size="sm" variant="secondary">📎 Upload</Btn>
                  </div>
                ))}
                <div style={{display:"flex",gap:9,justifyContent:"flex-end",marginTop:6}}>
                  <Btn variant="secondary">Save as Draft</Btn>
                  <Btn variant="primary">Submit Application 🚀</Btn>
                </div>
              </div>
            </Card>
            <div style={{display:"flex",flexDirection:"column",gap:13}}>
              <Card>
                <div style={{fontSize:13,fontWeight:700,marginBottom:12}}>📅 Admission Timeline</div>
                {[["Application Opens","Jan 15, 2026","done"],["Entrance Exam","Mar 5, 2026","done"],["Results Released","Mar 20, 2026","done"],["Acceptance Deadline","Apr 10, 2026","done"],["Resumption","Sep 8, 2026","upcoming"]].map(([l,d,s])=>(
                  <div key={l} style={{display:"flex",gap:10,alignItems:"center",padding:"8px 0",borderBottom:`1px solid ${C.border}`}}>
                    <div style={{width:22,height:22,borderRadius:"50%",background:s==="done"?C.accentLight:C.amberLight,border:`2px solid ${s==="done"?C.accent:C.amber}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,flexShrink:0}}>{s==="done"?"✓":"○"}</div>
                    <div><div style={{fontSize:12,fontWeight:600}}>{l}</div><div style={{fontSize:10,color:C.textMuted}}>{d}</div></div>
                  </div>
                ))}
              </Card>
              <Card>
                <div style={{fontSize:13,fontWeight:700,marginBottom:12}}>💳 Admission Fee</div>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:12,padding:"8px 0",borderBottom:`1px solid ${C.border}`}}><span>Application Fee</span><span style={{fontWeight:700}}>₦5,000</span></div>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:12,padding:"8px 0"}}><span>Acceptance Fee</span><span style={{fontWeight:700}}>₦25,000</span></div>
                <Btn variant="primary" style={{width:"100%",justifyContent:"center",marginTop:12}}>💳 Pay Online</Btn>
              </Card>
            </div>
          </div>
        )}

        {tab==="settings" && (
          <Card>
            <div style={{fontSize:13,fontWeight:700,marginBottom:16}}>⚙️ Admission Configuration</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
              <Input label="Admission Open Date"  value="2026-01-15" onChange={()=>{}} type="date"/>
              <Input label="Admission Close Date" value="2026-07-31" onChange={()=>{}} type="date"/>
              <Input label="Application Fee (₦)"  value="5000"       onChange={()=>{}} type="number"/>
              <Input label="Acceptance Fee (₦)"   value="25000"      onChange={()=>{}} type="number"/>
              <Sel label="Auto-Generate Student ID" value="yes" onChange={()=>{}} options={[{value:"yes",label:"Yes – Auto"},{value:"no",label:"No – Manual"}]}/>
              <Sel label="Require Entrance Exam" value="yes" onChange={()=>{}} options={[{value:"yes",label:"Yes"},{value:"no",label:"No"}]}/>
            </div>
            <div style={{marginTop:16}}><Btn variant="primary">💾 Save Settings</Btn></div>
          </Card>
        )}
      </div>

      {viewApp&&<Modal title={`Application — ${viewApp.name}`} onClose={()=>setViewApp(null)} width={520}>
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          {[["Full Name",viewApp.name],["Date of Birth",viewApp.dob],["Class Applied For",viewApp.applyClass],["Guardian",viewApp.guardian],["Phone",viewApp.phone],["Application Date",viewApp.date],["Documents",viewApp.docs?"Complete":"Incomplete"]].map(([k,v])=>(
            <div key={k} style={{display:"flex",justifyContent:"space-between",padding:"8px 0",borderBottom:`1px solid ${C.border}`,fontSize:13}}><span style={{color:C.textMuted}}>{k}</span><span style={{fontWeight:600}}>{v}</span></div>
          ))}
          <div style={{display:"flex",gap:9,justifyContent:"flex-end",marginTop:8}}>
            <Btn variant="danger"   onClick={()=>setViewApp(null)}>✗ Reject</Btn>
            <Btn variant="amber"    onClick={()=>setViewApp(null)}>📅 Schedule Interview</Btn>
            <Btn variant="primary"  onClick={()=>setViewApp(null)}>✅ Approve & Enroll</Btn>
          </div>
        </div>
      </Modal>}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// 3. ACADEMIC MANAGEMENT — Classes, Subjects, Study Materials, Assignments
// ═══════════════════════════════════════════════════════════════════════════════
const AddClassModal = ({ onClose, onCreated }) => {
  const [form, setForm]         = useState("");
  const [arm, setArm]           = useState("");
  const [capacity, setCapacity] = useState("40");
  const [saving, setSaving]     = useState(false);
  const [error, setError]       = useState(null);
  const fullName = `${form.trim()}${arm.trim().toUpperCase()}`.trim();

  const submit = async () => {
    if (!form.trim()) { setError("Enter a class/form name (e.g. JSS 3)."); return; }
    setSaving(true); setError(null);
    try {
      await createClass({ name: fullName, form: form.trim(), arm: arm.trim().toUpperCase(), level: form.trim(), capacity: Number(capacity) || 40 });
      onCreated();
    } catch (e) {
      setError(e?.message || e?.data?.error || "Failed to create class.");
      setSaving(false);
    }
  };

  return (
    <Modal title="🏫 Add Class" onClose={saving ? () => {} : onClose} width={460}>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
        <Input label="Class / Form" value={form} onChange={setForm} placeholder="e.g. JSS 3"/>
        <Input label="Arm (optional)" value={arm} onChange={setArm} placeholder="e.g. A"/>
        <Input label="Capacity" value={capacity} onChange={setCapacity} type="number" placeholder="40"/>
      </div>
      <div style={{ marginTop:12, fontSize:12, color:C.textMid }}>
        New class name: <strong style={{ color:C.text }}>{fullName || "—"}</strong>
      </div>
      {error && <div style={{ marginTop:14, padding:"9px 12px", borderRadius:8, background:C.coralLight, color:C.coral, fontSize:12, fontWeight:600 }}>{error}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:18 }}>
        <Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn>
        <Btn variant="primary" onClick={submit} disabled={saving}>{saving ? "Saving…" : "Create Class"}</Btn>
      </div>
    </Modal>
  );
};

// Rename a class (and adjust capacity). Duplicate names are rejected by the API.
const EditClassModal = ({ cls, onClose, onSaved }) => {
  const [name, setName]         = useState(cls.name || "");
  const [capacity, setCapacity] = useState(String(cls.capacity || 40));
  const [saving, setSaving]     = useState(false);
  const [error, setError]       = useState(null);
  const submit = async () => {
    const nm = name.trim();
    if (!nm) { setError("Class name is required."); return; }
    setSaving(true); setError(null);
    try { await updateClass(cls.id, { name: nm, capacity: Number(capacity) || 40 }); onSaved(); }
    catch (e) { setError(e?.message || e?.data?.message || "Could not update class."); setSaving(false); }
  };
  return (
    <Modal title="✏️ Edit Class" onClose={saving ? () => {} : onClose} width={440}>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
        <Input label="Class name" value={name} onChange={setName} placeholder="e.g. JSS 3A" style={{ gridColumn:"1 / -1" }}/>
        <Input label="Capacity" value={capacity} onChange={setCapacity} type="number" placeholder="40"/>
      </div>
      {error && <div style={{ marginTop:14, padding:"9px 12px", borderRadius:8, background:C.coralLight, color:C.coral, fontSize:12, fontWeight:600 }}>{error}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:18 }}>
        <Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn>
        <Btn variant="primary" onClick={submit} disabled={saving}>{saving ? "Saving…" : "Save Changes"}</Btn>
      </div>
    </Modal>
  );
};

// Delete a class. Confirm first; if students are still assigned, the API returns
// the count and we require the admin to move them to another class first.
const DeleteClassModal = ({ cls, classes, onClose, onDeleted }) => {
  const [count, setCount]   = useState(null);   // null = confirm step; >0 = reassign step
  const [target, setTarget] = useState("");
  const [busy, setBusy]     = useState(false);
  const [error, setError]   = useState(null);
  const others = (classes || []).filter(c => Number(c.id) !== Number(cls.id));
  const doDelete = async (reassignTo) => {
    setBusy(true); setError(null);
    try { await deleteClass(cls.id, reassignTo || undefined); onDeleted(reassignTo ? count : 0); }
    catch (e) {
      const n = e?.data?.students ?? e?.response?.data?.data?.students;
      if (n != null) setCount(Number(n));   // students block it → switch to reassign step
      else setError(e?.message || e?.data?.message || "Could not delete class.");
      setBusy(false);
    }
  };
  return (
    <Modal title="🗑 Delete Class" onClose={busy ? () => {} : onClose} width={460}>
      {count == null ? (
        <>
          <div style={{ fontSize:13, color:C.textMid, lineHeight:1.6 }}>
            Delete <strong>{cls.name}</strong>? This removes the class from active lists, rosters and dropdowns. This cannot be undone from here.
          </div>
          {error && <div style={{ marginTop:12, padding:"9px 12px", borderRadius:8, background:C.coralLight, color:C.coral, fontSize:12, fontWeight:600 }}>{error}</div>}
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:18 }}>
            <Btn variant="secondary" onClick={onClose} disabled={busy}>Cancel</Btn>
            <Btn variant="danger" onClick={() => doDelete()} disabled={busy}>{busy ? "Deleting…" : "Delete class"}</Btn>
          </div>
        </>
      ) : (
        <>
          <div style={{ fontSize:13, color:C.textMid, lineHeight:1.6 }}>
            <strong>{cls.name}</strong> still has <strong>{count}</strong> student{count===1?"":"s"} assigned. Move {count===1?"the student":"all of them"} to another class first — they'll be reassigned and then this class is deleted.
          </div>
          <div style={{ marginTop:14 }}>
            <Sel label="Move students to" value={target} onChange={setTarget}
                 options={[{ value:"", label: others.length ? "Select a class…" : "No other class — create one first" }, ...others.map(c => ({ value:String(c.id), label:c.name }))]}/>
          </div>
          {error && <div style={{ marginTop:12, padding:"9px 12px", borderRadius:8, background:C.coralLight, color:C.coral, fontSize:12, fontWeight:600 }}>{error}</div>}
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:18 }}>
            <Btn variant="secondary" onClick={onClose} disabled={busy}>Cancel</Btn>
            <Btn variant="danger" onClick={() => target && doDelete(Number(target))} disabled={busy || !target}>{busy ? "Working…" : `Move ${count} & delete`}</Btn>
          </div>
        </>
      )}
    </Modal>
  );
};

// Manage which subjects a class offers. Mapping a subject adds it to the class's
// curriculum; unmapping removes it AND clears any scores it has in the class, so
// it disappears from that class's report cards and broadsheet.
const ClassSubjectsModal = ({ cls, allSubjects, onClose }) => {
  const [mapped, setMapped]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [addId, setAddId]     = useState("");
  const [busy, setBusy]       = useState(false);
  const [err, setErr]         = useState(null);

  const reload = () => {
    setLoading(true);
    return getClassSubjects(cls.id)
      .then(r => setMapped(arrOf(r)))
      .catch(() => setMapped([]))
      .finally(() => setLoading(false));
  };
  useEffect(() => { reload(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [cls.id]);

  const mappedIds  = new Set(mapped.map(s => Number(s.id)));
  const available  = (allSubjects || []).filter(s => !mappedIds.has(Number(s.id)));

  const addSubject = async () => {
    if (!addId) return;
    setBusy(true); setErr(null);
    try { await mapClassSubject(cls.id, Number(addId)); setAddId(""); await reload(); }
    catch (e) { setErr(e?.message || e?.error || "Could not add subject."); }
    finally { setBusy(false); }
  };
  const removeSubject = async (s) => {
    const warn = s.has_grades == 1 || s.has_grades === true || s.has_grades === "1";
    if (!window.confirm(
      `Remove "${s.name}" from ${cls.name}?` +
      (warn ? `\n\nThis subject already has scores in this class — they will be permanently deleted for ALL terms, and it will disappear from this class's report cards and broadsheet.` : `\n\nIt will no longer appear in this class's grading, report cards or broadsheet.`) +
      `\n\nThis cannot be undone.`)) return;
    setBusy(true); setErr(null);
    try { await unmapClassSubject(cls.id, Number(s.id)); await reload(); }
    catch (e) { setErr(e?.message || e?.error || "Could not remove subject."); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={`📖 Subjects — ${cls.name}`} onClose={busy ? () => {} : onClose} width={520}>
      <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
        {/* Add a subject to this class */}
        <div style={{ display:"flex", gap:8, alignItems:"flex-end" }}>
          <Sel label="Add subject to class" value={addId} onChange={setAddId}
            options={[{value:"",label: available.length ? "Select subject…" : "All subjects already added"}, ...available.map(s=>({value:String(s.id),label:s.name}))]}
            style={{ flex:1 }}/>
          <Btn variant="primary" onClick={addSubject} disabled={busy || !addId}>+ Add</Btn>
        </div>

        {err && <div style={{ padding:"9px 12px", borderRadius:8, background:C.coralLight, color:"#991B1B", fontSize:12, fontWeight:500 }}>{err}</div>}

        {/* Currently mapped subjects */}
        <div style={{ border:`1px solid ${C.border}`, borderRadius:9, overflow:"hidden" }}>
          <div style={{ background:"#F8FAFC", padding:"8px 12px", fontSize:11, fontWeight:700, color:C.textMuted, textTransform:"uppercase" }}>
            Offered subjects ({mapped.length})
          </div>
          {loading ? (
            <div style={{ padding:"22px", textAlign:"center", fontSize:12, color:C.textMuted }}>Loading…</div>
          ) : mapped.length === 0 ? (
            <div style={{ padding:"22px", textAlign:"center", fontSize:12, color:C.textMuted }}>No subjects mapped to this class yet.</div>
          ) : mapped.map(s => (
            <div key={s.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"9px 12px", borderTop:`1px solid ${C.border}` }}>
              <div>
                <span style={{ fontSize:13, fontWeight:600 }}>{s.name}</span>
                {s.code && <span style={{ fontSize:10, color:C.textMuted, marginLeft:8 }}>{s.code}</span>}
                {(s.has_grades == 1 || s.has_grades === true || s.has_grades === "1") &&
                  <span style={{ fontSize:9, color:C.amber, marginLeft:8, fontWeight:700, textTransform:"uppercase" }}>has scores</span>}
              </div>
              <Btn size="sm" variant="danger" onClick={()=>removeSubject(s)} disabled={busy}>🗑 Unmap</Btn>
            </div>
          ))}
        </div>
        <div style={{ fontSize:11, color:C.textMuted }}>
          Unmapping a subject removes it from this class's curriculum and clears any of its scores in this class (all terms).
        </div>
      </div>
    </Modal>
  );
};

const AcademicMgmt = () => {
  const [tab, setTab] = useState("classes");
  const [matModal, setMatModal] = useState(false);
  const [asnModal, setAsnModal] = useState(false);
  const [classList, setClassList] = useState([]);
  const [classReload, setClassReload] = useState(0);
  const [showAddClass, setShowAddClass] = useState(false);
  const [subjectRows, setSubjectRows] = useState([]);
  const [subjReload, setSubjReload] = useState(0);
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [newSubject, setNewSubject] = useState({ name:"", code:"", department:"" });
  const [subjSaving, setSubjSaving] = useState(false);
  const [subjErr, setSubjErr] = useState(null);
  const [manageClass, setManageClass] = useState(null);   // class whose subjects we're editing
  const [editClass, setEditClass] = useState(null);       // class being renamed
  const [delClass, setDelClass] = useState(null);         // class being deleted (reassign flow)
  const [classToast, setClassToast] = useState("");
  const flashClass = m => { setClassToast(m); setTimeout(() => setClassToast(""), 2800); };

  useEffect(() => {
    let cancelled = false;
    getClasses().then(res => {
      if (cancelled) return;
      const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setClassList(list);
    }).catch(() => { if (!cancelled) setClassList([]); });
    return () => { cancelled = true; };
  }, [classReload]);

  useEffect(() => {
    let cancelled = false;
    getSubjects().then(res => { if (!cancelled) setSubjectRows(arrOf(res)); }).catch(() => { if (!cancelled) setSubjectRows([]); });
    return () => { cancelled = true; };
  }, [subjReload]);

  const saveSubject = async () => {
    const name = newSubject.name.trim();
    if (!name) { setSubjErr("Enter a subject name."); return; }
    setSubjSaving(true); setSubjErr(null);
    try {
      await createSubject({ name, code:newSubject.code.trim(), department:newSubject.department.trim() });
      setShowAddSubject(false); setNewSubject({ name:"", code:"", department:"" });
      setSubjReload(k => k + 1);
    } catch (e) { setSubjErr(e?.message || e?.data?.message || "Could not add subject."); }
    finally { setSubjSaving(false); }
  };
  const removeSubject = async (s) => {
    if (!window.confirm(`Remove "${s.name}"? It will no longer be available for grading or exams.`)) return;
    try { await deleteSubject(s.id); setSubjReload(k => k + 1); }
    catch (e) { window.alert(e?.message || e?.data?.message || "Could not remove subject."); }
  };

  const materials = [
    {id:"M001",title:"Introduction to Algebra",subject:"Mathematics",class:"JSS 3",type:"PDF",   size:"2.4MB",uploader:"Mrs. Adeyemi",date:"2026-05-15"},
    {id:"M002",title:"Photosynthesis Explained",subject:"Biology",   class:"SSS 1",type:"Video", size:"84MB", uploader:"Ms. Ngozi Ike", date:"2026-05-12"},
    {id:"M003",title:"Grammar & Composition",   subject:"English",   class:"JSS 2",type:"PDF",   size:"1.1MB",uploader:"Mr. Charles Osei",date:"2026-05-10"},
    {id:"M004",title:"Newton's Laws Podcast",   subject:"Physics",   class:"SSS 2",type:"Audio", size:"18MB", uploader:"Mrs. Adeyemi",date:"2026-05-08"},
  ];
  const assignments = [
    {id:"A001",title:"Solve Quadratic Equations",subject:"Mathematics",class:"SSS 2B",due:"2026-05-28",submitted:18,total:28,status:"Open"},
    {id:"A002",title:"Write a Descriptive Essay",subject:"English",   class:"JSS 3A",due:"2026-05-25",submitted:26,total:30,status:"Closed"},
    {id:"A003",title:"Dissection Lab Report",    subject:"Biology",   class:"SSS 1A",due:"2026-05-30",submitted:5, total:25,status:"Open"},
  ];
  const typeIcon = t => ({PDF:"📄",Video:"🎥",Audio:"🎧",DOC:"📝"})[t]||"📁";
  const typeColor = t => ({PDF:"blue",Video:"purple",Audio:"teal",DOC:"orange"})[t]||"gray";

  return (
    <div className="fi">
      <Tabs tabs={[{id:"classes",label:"🏫 Classes & Subjects"},{id:"materials",label:"📚 Study Materials"},{id:"assignments",label:"📝 Assignments"}]} active={tab} onChange={setTab}/>
      <div style={{marginTop:16}}>

        {tab==="classes" && (
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
            <Card>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:13}}>
                <div style={{fontSize:13,fontWeight:700}}>🏫 Classes / Forms</div>
                <Btn size="sm" variant="primary" onClick={()=>setShowAddClass(true)}>+ Add Class</Btn>
              </div>
              {classList.length===0 ? (
                <div style={{padding:"22px 0",textAlign:"center",fontSize:12,color:C.textMuted}}>No classes yet. Click “+ Add Class” to create one.</div>
              ) : (
              <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
                {classList.map(cls=>(
                  <div key={cls.id} onClick={()=>setManageClass(cls)} title="Manage subjects for this class"
                    style={{padding:"10px 12px",borderRadius:9,border:`1px solid ${C.border}`,background:"#F8FAFC",textAlign:"center",cursor:"pointer",transition:"box-shadow .15s,transform .15s"}}
                    onMouseEnter={e=>{e.currentTarget.style.boxShadow="0 4px 14px rgba(0,0,0,.08)";e.currentTarget.style.transform="translateY(-1px)";}}
                    onMouseLeave={e=>{e.currentTarget.style.boxShadow="none";e.currentTarget.style.transform="translateY(0)";}}>
                    <div style={{fontSize:12,fontWeight:700}}>{cls.name}</div>
                    <div style={{fontSize:10,color:C.textMuted,marginTop:3}}>Capacity {cls.capacity||40}</div>
                    <div style={{fontSize:10,color:C.accentDark,marginTop:4,fontWeight:600}}>📖 Manage subjects</div>
                    <div style={{display:"flex",gap:6,justifyContent:"center",marginTop:7}} onClick={e=>e.stopPropagation()}>
                      <button onClick={()=>setEditClass(cls)} title="Rename this class" style={{fontSize:10,fontWeight:700,color:C.accentDark,background:"#fff",border:`1px solid ${C.border}`,borderRadius:6,padding:"3px 8px",cursor:"pointer"}}>✏️ Edit</button>
                      <button onClick={()=>setDelClass(cls)} title="Delete this class" style={{fontSize:10,fontWeight:700,color:C.coral,background:"#fff",border:`1px solid ${C.border}`,borderRadius:6,padding:"3px 8px",cursor:"pointer"}}>🗑 Delete</button>
                    </div>
                  </div>
                ))}
              </div>
              )}
            </Card>
            <Card>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:13}}>
                <div style={{fontSize:13,fontWeight:700}}>📖 Subjects & Curriculum</div>
                <Btn size="sm" variant="primary" onClick={()=>{ setSubjErr(null); setShowAddSubject(true); }}>+ Add Subject</Btn>
              </div>
              {subjectRows.length===0 ? (
                <div style={{padding:"22px 0",textAlign:"center",fontSize:12,color:C.textMuted}}>No subjects yet. Click “+ Add Subject” to create one.</div>
              ) : subjectRows.map((s,i)=>(
                <div key={s.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 0",borderBottom:`1px solid ${C.border}`}}>
                  <div style={{display:"flex",alignItems:"center",gap:9}}>
                    <div style={{width:28,height:28,borderRadius:7,background:[C.sky,C.accent,C.amber,C.purple,C.coral,C.teal,C.orange,C.sky][i%8]+"22",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13}}>{["📐","📖","🔬","⚡","🧪","📜","🗺️","💻"][i%8]}</div>
                    <div>
                      <div style={{fontSize:13,fontWeight:600}}>{s.name}</div>
                      {(s.code||s.department)&&<div style={{fontSize:10,color:C.textMuted}}>{[s.code,s.department].filter(Boolean).join(" · ")}</div>}
                    </div>
                  </div>
                  <div style={{display:"flex",gap:7,alignItems:"center"}}>
                    <Btn size="sm" variant="ghost" onClick={()=>removeSubject(s)} title="Remove subject">🗑</Btn>
                  </div>
                </div>
              ))}
            </Card>
          </div>
        )}

        {tab==="materials" && (
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
              <div style={{display:"flex",gap:9}}>
                <Sel label="" value="all" onChange={()=>{}} options={[{value:"all",label:"All Subjects"},...SUBJECTS.map(s=>({value:s,label:s}))]} style={{width:190}}/>
                <Sel label="" value="all" onChange={()=>{}} options={[{value:"all",label:"All Types"},{value:"PDF",label:"PDF"},{value:"Video",label:"Video"},{value:"Audio",label:"Audio"}]} style={{width:130}}/>
              </div>
              <Btn variant="primary" onClick={()=>setMatModal(true)}>📎 Upload Material</Btn>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:12}}>
              {materials.map(m=>(
                <Card key={m.id} style={{display:"flex",gap:13,alignItems:"center"}}>
                  <div style={{width:48,height:48,borderRadius:11,background:C[typeColor(m.type)+"Light"]||"#F3F4F6",border:`1px solid ${C[typeColor(m.type)]||C.border}33`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,flexShrink:0}}>{typeIcon(m.type)}</div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:13,fontWeight:700}}>{m.title}</div>
                    <div style={{fontSize:11,color:C.textMuted,marginTop:3}}>{m.subject} · {m.class} · {m.size}</div>
                    <div style={{fontSize:10,color:C.textMuted,marginTop:2}}>Uploaded by {m.uploader} on {m.date}</div>
                  </div>
                  <div style={{display:"flex",flexDirection:"column",gap:6,alignItems:"flex-end"}}>
                    <Badge color={typeColor(m.type)} size="sm">{m.type}</Badge>
                    <div style={{display:"flex",gap:5}}><Btn size="sm" variant="ghost">👁 View</Btn><Btn size="sm" variant="ghost">⬇️</Btn></div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {tab==="assignments" && (
          <div>
            <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginBottom:14}}>
              <Btn variant="primary" onClick={()=>setAsnModal(true)}>+ Create Assignment</Btn>
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:12}}>
              {assignments.map(a=>{
                const pct=Math.round(a.submitted/a.total*100);
                return(
                  <Card key={a.id}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:12}}>
                      <div>
                        <div style={{fontSize:14,fontWeight:700}}>{a.title}</div>
                        <div style={{fontSize:11,color:C.textMuted,marginTop:3}}>{a.subject} · {a.class} · Due: <strong style={{color:a.status==="Open"?C.amber:C.textMuted}}>{a.due}</strong></div>
                      </div>
                      <Badge color={a.status==="Open"?"green":"gray"}>{a.status}</Badge>
                    </div>
                    <div style={{display:"flex",alignItems:"center",gap:12}}>
                      <div style={{flex:1,height:6,borderRadius:99,background:C.border}}><div style={{height:6,borderRadius:99,background:pct>=80?C.accent:pct>=50?C.amber:C.coral,width:pct+"%"}}/></div>
                      <span style={{fontSize:12,fontWeight:700,minWidth:60,textAlign:"right"}}>{a.submitted}/{a.total} submitted</span>
                      <Btn size="sm" variant="secondary">View Submissions</Btn>
                      {a.status==="Open"&&<Btn size="sm" variant="ghost">Close</Btn>}
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {showAddClass && (
        <AddClassModal
          onClose={()=>setShowAddClass(false)}
          onCreated={()=>{ setShowAddClass(false); setClassReload(k=>k+1); }}
        />
      )}

      {showAddSubject && (
        <Modal title="📖 Add Subject" onClose={subjSaving?()=>{}:()=>setShowAddSubject(false)} width={460}>
          <div style={{display:"flex",flexDirection:"column",gap:12}}>
            <Input label="Subject Name" value={newSubject.name} onChange={v=>setNewSubject(p=>({...p,name:v}))} placeholder="e.g. Further Mathematics"/>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              <Input label="Code (optional)" value={newSubject.code} onChange={v=>setNewSubject(p=>({...p,code:v}))} placeholder="e.g. MTH"/>
              <Input label="Department (optional)" value={newSubject.department} onChange={v=>setNewSubject(p=>({...p,department:v}))} placeholder="e.g. Sciences"/>
            </div>
            {subjErr && <div style={{padding:"9px 12px",borderRadius:8,background:C.coralLight,color:"#991B1B",fontSize:12,fontWeight:500}}>{subjErr}</div>}
            <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}>
              <Btn variant="secondary" onClick={()=>setShowAddSubject(false)} disabled={subjSaving}>Cancel</Btn>
              <Btn variant="primary" onClick={saveSubject} disabled={subjSaving||!newSubject.name.trim()}>{subjSaving?"Saving…":"Add Subject"}</Btn>
            </div>
          </div>
        </Modal>
      )}

      {manageClass && (
        <ClassSubjectsModal cls={manageClass} allSubjects={subjectRows} onClose={()=>setManageClass(null)}/>
      )}
      {editClass && (
        <EditClassModal cls={editClass}
          onClose={()=>setEditClass(null)}
          onSaved={()=>{ setEditClass(null); flashClass("Class updated."); setClassReload(k=>k+1); }}/>
      )}
      {delClass && (
        <DeleteClassModal cls={delClass} classes={classList}
          onClose={()=>setDelClass(null)}
          onDeleted={(moved)=>{ setDelClass(null); flashClass(moved ? `Moved ${moved} student${moved===1?"":"s"} & deleted the class.` : "Class deleted."); setClassReload(k=>k+1); }}/>
      )}
      {classToast && <div style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600,boxShadow:"0 8px 28px rgba(0,0,0,.2)",borderLeft:`4px solid ${C.accent}`}}>{classToast}</div>}

      {matModal&&<Modal title="📎 Upload Study Material" onClose={()=>setMatModal(false)} width={500}>
        <div style={{display:"flex",flexDirection:"column",gap:12}}>
          <Input label="Title" value="" onChange={()=>{}} placeholder="e.g. Introduction to Algebra"/>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            <Sel label="Subject" value="Mathematics" onChange={()=>{}} options={SUBJECTS.map(s=>({value:s,label:s}))}/>
            <Sel label="Class"   value="JSS 3A"      onChange={()=>{}} options={CLASSES.map(c=>({value:c,label:c}))}/>
            <Sel label="Material Type" value="PDF"   onChange={()=>{}} options={["PDF","Video","Audio","DOC","Link"].map(t=>({value:t,label:t}))}/>
          </div>
          <div style={{border:`2px dashed ${C.border}`,borderRadius:10,padding:"20px",textAlign:"center",background:"#F8FAFC"}}>
            <div style={{fontSize:22,marginBottom:6}}>📁</div>
            <div style={{fontSize:12,color:C.textMid}}>Drag & drop file or click to browse</div>
            <div style={{fontSize:10,color:C.textMuted,marginTop:3}}>PDF, MP4, MP3, DOC — Max 100MB</div>
            <Btn variant="secondary" size="sm" style={{marginTop:9}}>Browse</Btn>
          </div>
          <div style={{display:"flex",gap:9,justifyContent:"flex-end"}}><Btn variant="secondary" onClick={()=>setMatModal(false)}>Cancel</Btn><Btn variant="primary" onClick={()=>setMatModal(false)}>📎 Upload</Btn></div>
        </div>
      </Modal>}

      {asnModal&&<Modal title="+ Create Assignment" onClose={()=>setAsnModal(false)} width={500}>
        <div style={{display:"flex",flexDirection:"column",gap:12}}>
          <Input label="Assignment Title" value="" onChange={()=>{}} placeholder="e.g. Solve Quadratic Equations"/>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            <Sel label="Subject" value="Mathematics" onChange={()=>{}} options={SUBJECTS.map(s=>({value:s,label:s}))}/>
            <Sel label="Class"   value="SSS 2B"      onChange={()=>{}} options={CLASSES.map(c=>({value:c,label:c}))}/>
            <Input label="Due Date" value="" onChange={()=>{}} type="datetime-local"/>
            <Input label="Max Score" value="20" onChange={()=>{}} type="number"/>
          </div>
          <div><label style={{fontSize:11,fontWeight:700,color:C.textMid,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>Instructions</label><textarea placeholder="Describe the assignment, resources, submission format…" style={{width:"100%",padding:"8px 11px",borderRadius:8,border:`1px solid ${C.border}`,fontSize:13,minHeight:80,resize:"none",outline:"none",fontFamily:"Sora,sans-serif"}} onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>e.target.style.borderColor=C.border}/></div>
          <div style={{display:"flex",gap:9,justifyContent:"flex-end"}}><Btn variant="secondary" onClick={()=>setAsnModal(false)}>Cancel</Btn><Btn variant="primary" onClick={()=>setAsnModal(false)}>📝 Create Assignment</Btn></div>
        </div>
      </Modal>}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// 4. TRANSPORT MANAGEMENT
// ═══════════════════════════════════════════════════════════════════════════════
const Transport = () => {
  const [tab, setTab]           = useState("routes");
  const [terms, setTerms]       = useState([]);
  const [termId, setTermId]     = useState(null);
  const [routes, setRoutes]     = useState([]);
  const [assigns, setAssigns]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [routeModal, setRouteModal] = useState(null);   // {} = new, route obj = edit
  const [assignOpen, setAssignOpen] = useState(false);
  const [feeRow, setFeeRow]     = useState(null);        // assignment row being paid
  const [toast, setToast]       = useState("");
  const flash = m => { setToast(m); setTimeout(() => setToast(""), 2800); };
  const naira = n => "₦" + Number(n || 0).toLocaleString();

  const loadRoutes  = () => getRoutes().then(r => setRoutes(arrOf(r))).catch(() => setRoutes([]));
  const loadAssigns = (t) => getTransportAssignments(t).then(r => setAssigns(arrOf(r))).catch(() => setAssigns([]));

  useEffect(() => {
    let dead = false;
    (async () => {
      setLoading(true);
      try {
        const tr = await getTerms();
        const ts = arrOf(tr);
        if (dead) return;
        setTerms(ts);
        const cur = ts.find(t => t.is_current) || ts[0];
        const tid = cur?.id ?? null;
        setTermId(tid);
        await Promise.all([loadRoutes(), loadAssigns(tid)]);
      } finally { if (!dead) setLoading(false); }
    })();
    return () => { dead = true; };
  }, []);

  useEffect(() => { if (termId) loadAssigns(termId); }, [termId]);

  const saveRoute = async (form) => {
    try {
      if (form.id) await updateRoute(form.id, form); else await createRoute(form);
      setRouteModal(null); flash("Route saved."); loadRoutes();
    } catch (e) { flash(e?.message || e?.data?.message || "Could not save route."); }
  };
  const removeRoute = async (r) => {
    if (!window.confirm(`Delete route "${r.name}"? This also removes its student assignments.`)) return;
    try { await deleteRoute(r.id); flash("Route deleted."); loadRoutes(); loadAssigns(termId); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not delete route."); }
  };
  const removeAssign = async (a) => {
    if (!window.confirm(`Remove ${a.first_name} ${a.last_name} from ${a.route_name}?`)) return;
    try { await unassignTransport(a.id); flash("Removed."); loadAssigns(termId); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not remove."); }
  };

  const enrolledTotal = assigns.length;
  const withDriver    = routes.filter(r => (r.driver_name || "").trim());

  return (
    <div className="fi">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
        <Tabs tabs={[{id:"routes",label:"🚌 Routes"},{id:"drivers",label:"🧑‍✈️ Drivers"},{id:"tracking",label:"📍 Student Pickup"},{id:"fees",label:"💳 Transport Fees"}]} active={tab} onChange={setTab}/>
        {(tab==="tracking"||tab==="fees") && terms.length>0 && (
          <Sel value={termId?String(termId):""} onChange={v=>setTermId(Number(v))}
               options={terms.map(t=>({value:String(t.id),label:t.name+(t.is_current?" (current)":"")}))} style={{width:190}}/>
        )}
      </div>
      <div style={{marginTop:16}}>
        {loading ? <Card style={{textAlign:"center",color:C.textMuted,padding:"44px"}}>Loading transport…</Card> : <>

        {tab==="routes" && (
          <div>
            <div style={{display:"flex",justifyContent:"flex-end",marginBottom:14}}><Btn variant="primary" onClick={()=>setRouteModal({})}>+ Add Route</Btn></div>
            {routes.length===0 ? (
              <Card style={{textAlign:"center",padding:"48px 16px"}}><div style={{fontSize:34,marginBottom:10}}>🚌</div><div style={{fontSize:15,fontWeight:700,marginBottom:6}}>No routes yet</div><div style={{fontSize:13,color:C.textMid}}>Add your first bus route to get started.</div></Card>
            ) : (
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))",gap:13}}>
              {routes.map(r=>{
                const full = r.capacity && Number(r.enrolled)>=Number(r.capacity);
                return(
                <Card key={r.id}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:12}}>
                    <div style={{display:"flex",gap:11,alignItems:"center"}}>
                      <div style={{width:44,height:44,borderRadius:11,background:C.sky+"22",display:"flex",alignItems:"center",justifyContent:"center",fontSize:22}}>🚌</div>
                      <div><div style={{fontSize:14,fontWeight:700}}>{r.name}</div><div style={{fontSize:11,color:C.textMuted}}>Bus: {r.bus_number||"—"}</div></div>
                    </div>
                    <Badge color={!Number(r.is_active)?"gray":full?"red":"green"} size="sm">{!Number(r.is_active)?"Inactive":full?"Full":"Active"}</Badge>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10,marginBottom:12}}>
                    {[["Driver",(r.driver_name||"—").split(" ").slice(-1)[0]],["Capacity",r.capacity||"—"],["Enrolled",r.enrolled||0]].map(([l,v])=>(
                      <div key={l} style={{textAlign:"center",padding:"8px",borderRadius:8,background:"#F8FAFC"}}>
                        <div style={{fontSize:14,fontWeight:700}}>{v}</div><div style={{fontSize:9,color:C.textMuted}}>{l}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <span style={{fontSize:13,fontWeight:700,color:C.accentDark}}>{naira(r.term_fee)}<span style={{fontSize:10,color:C.textMuted,fontWeight:400}}>/term</span></span>
                    <div style={{display:"flex",gap:7}}><Btn size="sm" variant="ghost" onClick={()=>setRouteModal(r)}>✏️ Edit</Btn><Btn size="sm" variant="ghost" onClick={()=>removeRoute(r)}>🗑</Btn></div>
                  </div>
                </Card>
              );})}
            </div>
            )}
          </div>
        )}

        {tab==="drivers" && (
          <div>
            <div style={{fontSize:11,color:C.textMuted,marginBottom:10}}>Drivers are managed per route. Add or edit a driver on its route.</div>
            {withDriver.length===0 ? (
              <Card style={{textAlign:"center",padding:"40px 16px",color:C.textMid}}>No drivers assigned to any route yet.</Card>
            ) : (
            <Card style={{padding:0,overflowX:"auto"}}>
              <table style={{width:"100%",borderCollapse:"collapse"}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["Driver","Phone","Assigned Route","Bus No.","Status","Action"].map(h=><th key={h} style={{padding:"10px 13px",textAlign:"left",fontSize:10,fontWeight:700,color:C.textMuted,textTransform:"uppercase"}}>{h}</th>)}</tr></thead>
                <tbody>
                  {withDriver.map(r=>(
                    <tr key={r.id} style={{borderBottom:`1px solid ${C.border}`}}>
                      <td style={{padding:"10px 13px"}}><div style={{display:"flex",alignItems:"center",gap:9}}><Avatar initials={(r.driver_name||"").split(" ").map(w=>w[0]).slice(0,2).join("")} size={28} color={C.sky}/><span style={{fontSize:13,fontWeight:600}}>{r.driver_name}</span></div></td>
                      <td style={{padding:"10px 13px",fontSize:12}}>{r.driver_phone||"—"}</td>
                      <td style={{padding:"10px 13px",fontSize:12}}>{r.name}</td>
                      <td style={{padding:"10px 13px",fontSize:12,fontFamily:"monospace"}}>{r.bus_number||"—"}</td>
                      <td style={{padding:"10px 13px"}}><Badge color={Number(r.is_active)?"green":"gray"} size="sm">{Number(r.is_active)?"Active":"Inactive"}</Badge></td>
                      <td style={{padding:"10px 13px"}}><Btn size="sm" variant="secondary" onClick={()=>setRouteModal(r)}>Edit</Btn></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            )}
          </div>
        )}

        {tab==="tracking" && (
          <div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12,marginBottom:16}}>
              <StatCard label="Total Routes"    value={routes.length}        color={C.sky}    icon="🗺️"/>
              <StatCard label="Students on Bus"  value={enrolledTotal}        color={C.accent} icon="👨‍🎓"/>
              <StatCard label="Drivers"          value={withDriver.length}    color={C.purple} icon="🧑‍✈️"/>
            </div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <div style={{fontSize:13,fontWeight:700}}>📍 Assigned Students</div>
              <Btn variant="primary" size="sm" onClick={()=>setAssignOpen(true)} disabled={routes.length===0}>+ Assign Student</Btn>
            </div>
            {assigns.length===0 ? (
              <Card style={{textAlign:"center",padding:"40px 16px",color:C.textMid}}>No students assigned to a route this term. {routes.length===0?"Add a route first.":""}</Card>
            ) : (
            <Card style={{padding:0,overflowX:"auto"}}>
              <table style={{width:"100%",borderCollapse:"collapse"}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["Student","Class","Route","Pickup Point","Action"].map(h=><th key={h} style={{padding:"10px 13px",textAlign:"left",fontSize:10,fontWeight:700,color:C.textMuted,textTransform:"uppercase"}}>{h}</th>)}</tr></thead>
                <tbody>
                  {assigns.map(a=>(
                    <tr key={a.id} style={{borderBottom:`1px solid ${C.border}`}}>
                      <td style={{padding:"10px 13px",fontSize:12,fontWeight:600}}>{a.first_name} {a.last_name}<div style={{fontSize:10,color:C.textMuted,fontFamily:"monospace"}}>{a.admission_no}</div></td>
                      <td style={{padding:"10px 13px",fontSize:12}}>{a.class_name}</td>
                      <td style={{padding:"10px 13px",fontSize:12}}>{a.route_name}</td>
                      <td style={{padding:"10px 13px",fontSize:12}}>{a.pickup_point||"—"}</td>
                      <td style={{padding:"10px 13px"}}><Btn size="sm" variant="ghost" onClick={()=>removeAssign(a)}>🗑 Remove</Btn></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            )}
          </div>
        )}

        {tab==="fees" && (
          <div>
            {assigns.length===0 ? (
              <Card style={{textAlign:"center",padding:"40px 16px",color:C.textMid}}>No transport assignments this term.</Card>
            ) : (
            <Card style={{padding:0,overflowX:"auto"}}>
              <table style={{width:"100%",borderCollapse:"collapse"}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["Student","Route","Term Fee","Paid","Balance","Status","Action"].map(h=><th key={h} style={{padding:"10px 13px",textAlign:"left",fontSize:10,fontWeight:700,color:C.textMuted,textTransform:"uppercase"}}>{h}</th>)}</tr></thead>
                <tbody>
                  {assigns.map(a=>{const fee=Number(a.term_fee||0),paid=Number(a.fee_paid||0),bal=fee-paid;return(
                    <tr key={a.id} style={{borderBottom:`1px solid ${C.border}`}}>
                      <td style={{padding:"10px 13px",fontSize:12,fontWeight:600}}>{a.first_name} {a.last_name}</td>
                      <td style={{padding:"10px 13px",fontSize:12}}>{a.route_name}</td>
                      <td style={{padding:"10px 13px",fontSize:12,fontFamily:"monospace"}}>{naira(fee)}</td>
                      <td style={{padding:"10px 13px",fontSize:12,fontFamily:"monospace",color:C.accentDark}}>{naira(paid)}</td>
                      <td style={{padding:"10px 13px",fontSize:12,fontFamily:"monospace",color:bal>0?C.coral:C.textMuted}}>{naira(bal)}</td>
                      <td style={{padding:"10px 13px"}}><Badge color={paid>=fee&&fee>0?"green":paid>0?"amber":"gray"} size="sm">{paid>=fee&&fee>0?"Paid":paid>0?"Part":"Unpaid"}</Badge></td>
                      <td style={{padding:"10px 13px"}}><Btn size="sm" variant="secondary" onClick={()=>setFeeRow(a)}>Record</Btn></td>
                    </tr>
                  );})}
                </tbody>
              </table>
            </Card>
            )}
          </div>
        )}
        </>}
      </div>

      {routeModal && <RouteModal route={routeModal} onClose={()=>setRouteModal(null)} onSave={saveRoute}/>}
      {assignOpen && <AssignTransportModal routes={routes} termId={termId} onClose={()=>setAssignOpen(false)} onDone={()=>{setAssignOpen(false); loadAssigns(termId); loadRoutes();}} flash={flash}/>}
      {feeRow && <RecordFeeModal row={feeRow} onClose={()=>setFeeRow(null)} onDone={()=>{setFeeRow(null); loadAssigns(termId);}} flash={flash}/>}
      {toast && <div style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600}}>{toast}</div>}
    </div>
  );
};

// Add / edit a bus route (also where a route's driver is set).
const RouteModal = ({ route, onClose, onSave }) => {
  const isEdit = !!route.id;
  const [f, setF] = useState({
    id: route.id, name: route.name||"", bus_number: route.bus_number||"",
    driver_name: route.driver_name||"", driver_phone: route.driver_phone||"",
    capacity: route.capacity!=null?String(route.capacity):"", term_fee: route.term_fee!=null?String(route.term_fee):"",
    is_active: route.is_active!=null?Number(route.is_active):1,
  });
  const [saving, setSaving] = useState(false);
  const set = k => v => setF(p => ({ ...p, [k]: v }));
  const submit = async () => {
    if (!f.name.trim()) return;
    setSaving(true);
    await onSave({ ...f, capacity: f.capacity===""?null:Number(f.capacity), term_fee: Number(f.term_fee||0), is_active: Number(f.is_active) });
    setSaving(false);
  };
  return (
    <Modal title={isEdit?"Edit Route":"Add Route"} onClose={saving?()=>{}:onClose} width={560}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
        <Input label="Route Name" value={f.name} onChange={set("name")} placeholder="e.g. Lekki – Victoria Island" style={{gridColumn:"1 / -1"}}/>
        <Input label="Bus Number" value={f.bus_number} onChange={set("bus_number")} placeholder="e.g. LND-342-AA"/>
        <Input label="Capacity" value={f.capacity} onChange={set("capacity")} type="number" placeholder="e.g. 35"/>
        <Input label="Driver Name" value={f.driver_name} onChange={set("driver_name")} placeholder="Driver's full name"/>
        <Input label="Driver Phone" value={f.driver_phone} onChange={set("driver_phone")} placeholder="+234 …"/>
        <Input label="Term Fee (₦)" value={f.term_fee} onChange={set("term_fee")} type="number" placeholder="e.g. 25000"/>
        <Sel label="Status" value={String(f.is_active)} onChange={v=>set("is_active")(Number(v))} options={[{value:"1",label:"Active"},{value:"0",label:"Inactive"}]}/>
      </div>
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:18}}>
        <Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn>
        <Btn variant="primary" onClick={submit} disabled={saving||!f.name.trim()}>{saving?"Saving…":(isEdit?"Save Changes":"Create Route")}</Btn>
      </div>
    </Modal>
  );
};

// Assign a student (picked by class) to a route for the current term.
const AssignTransportModal = ({ routes, termId, onClose, onDone, flash }) => {
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState("");
  const [students, setStudents] = useState([]);
  const [f, setF] = useState({ student_id:"", route_id:"", pickup_point:"" });
  const [saving, setSaving] = useState(false);
  const set = k => v => setF(p => ({ ...p, [k]: v }));
  useEffect(() => { getClasses().then(r => setClasses(arrOf(r))).catch(()=>setClasses([])); }, []);
  useEffect(() => {
    if (!classId) { setStudents([]); return; }
    getStudents({ class_id: classId, per_page: 200 }).then(r => setStudents(arrOf(r,"students"))).catch(()=>setStudents([]));
  }, [classId]);
  const submit = async () => {
    if (!f.student_id || !f.route_id) { flash("Pick a student and a route."); return; }
    setSaving(true);
    try { await assignTransport({ student_id:Number(f.student_id), route_id:Number(f.route_id), term_id:termId, pickup_point:f.pickup_point||null }); flash("Student assigned."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not assign."); setSaving(false); }
  };
  return (
    <Modal title="Assign Student to Route" onClose={saving?()=>{}:onClose} width={520}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
        <Sel label="Class" value={classId} onChange={v=>{setClassId(v); set("student_id")("");}} options={[{value:"",label:"Select class…"},...classes.map(c=>({value:String(c.id),label:c.name}))]}/>
        <Sel label="Student" value={f.student_id} onChange={set("student_id")} options={[{value:"",label:classId?"Select student…":"Pick a class first"},...students.map(s=>({value:String(s.id),label:`${s.first_name} ${s.last_name}`}))]}/>
        <Sel label="Route" value={f.route_id} onChange={set("route_id")} options={[{value:"",label:"Select route…"},...routes.map(r=>({value:String(r.id),label:r.name}))]}/>
        <Input label="Pickup Point" value={f.pickup_point} onChange={set("pickup_point")} placeholder="e.g. Admiralty Way"/>
      </div>
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:18}}>
        <Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn>
        <Btn variant="primary" onClick={submit} disabled={saving}>{saving?"Assigning…":"Assign"}</Btn>
      </div>
    </Modal>
  );
};

// Record the transport fee paid for one assignment.
const RecordFeeModal = ({ row, onClose, onDone, flash }) => {
  const [amt, setAmt] = useState(String(row.fee_paid||0));
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    setSaving(true);
    try { await recordTransportFee({ id: row.id, fee_paid: Number(amt||0) }); flash("Payment recorded."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not record payment."); setSaving(false); }
  };
  return (
    <Modal title="Record Transport Fee" onClose={saving?()=>{}:onClose} width={420}>
      <div style={{fontSize:13,color:C.textMid,marginBottom:12}}>{row.first_name} {row.last_name} · {row.route_name} · Term fee <strong>₦{Number(row.term_fee||0).toLocaleString()}</strong></div>
      <Input label="Total Amount Paid (₦)" value={amt} onChange={setAmt} type="number" placeholder="0"/>
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:18}}>
        <Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn>
        <Btn variant="primary" onClick={submit} disabled={saving}>{saving?"Saving…":"Save"}</Btn>
      </div>
    </Modal>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// 5. CERTIFICATES & ID CARDS
// ═══════════════════════════════════════════════════════════════════════════════
// Real, data-driven ID cards / certificates / admit cards. Uses the live school
// profile (name, logo, address, phone, email) + the selected class's students,
// with locally-generated QR codes. No dummy data.
const ID_DESIGNS = [
  { id:"wave",    label:"Wave (portrait, 2-sided)" },
  { id:"classic", label:"Classic (landscape)" },
];
const Certificates = () => {
  const [tab, setTab] = useState("idcards");
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState("");
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [school, setSchool] = useState(null);
  const [session, setSession] = useState("");
  const [design, setDesign] = useState("wave");
  const [selected, setSelected] = useState(() => new Set());
  const [qrMap, setQrMap] = useState({});
  // certificates / admit-card options
  const [certType, setCertType] = useState("Achievement");
  const [admit, setAdmit] = useState({ title:"", date:"", time:"", venue:"" });
  // printing
  const [printList, setPrintList] = useState([]);
  const [printKind, setPrintKind] = useState("idcard");
  const [printName, setPrintName] = useState("ID Cards");
  const [pendingPrint, setPendingPrint] = useState(false);

  useEffect(() => {
    getClasses().then(r=>{ const l=arrOf(r); setClasses(l); if(l[0]) setClassId(String(l[0].id)); }).catch(()=>{});
    getSchoolSettings().then(r=> setSchool(r?.data ?? r)).catch(()=>{});
    getPublicSchoolInfo().then(i=> setSession(i?.session||"")).catch(()=>{});
  }, []);

  useEffect(() => {
    if(!classId){ setStudents([]); return; }
    let live=true; setLoading(true); setSelected(new Set());
    getStudents({ class_id:classId, per_page:300 })
      .then(r=>{ if(live) setStudents(arrOf(r,"students").map(normStudent)); })
      .catch(()=>{ if(live) setStudents([]); })
      .finally(()=>{ if(live) setLoading(false); });
    return ()=>{ live=false; };
  }, [classId]);

  // Generate a QR per student (local, offline — encodes school · name · ID).
  useEffect(() => {
    let live=true;
    (async()=>{
      const map={};
      for(const s of students){
        const sid = s.student_id || s.admission_number || s.id;
        try { map[s.id] = await QRCode.toDataURL(`${school?.name||"School"} | ${s.name} | ID:${sid}`, { margin:1, width:140, color:{ dark:"#0D1B2A", light:"#ffffff" } }); } catch { /* noop */ }
      }
      if(live) setQrMap(map);
    })();
    return ()=>{ live=false; };
  }, [students, school?.name]);

  useEffect(() => { if(pendingPrint && printList.length){ printSheet(printName); setPendingPrint(false); } }, [pendingPrint, printList, printName]);

  const className = classes.find(c=>String(c.id)===String(classId))?.name || "";
  const toggle = id => setSelected(p=>{ const n=new Set(p); n.has(id)?n.delete(id):n.add(id); return n; });
  const allSelected = students.length>0 && students.every(s=>selected.has(s.id));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(students.map(s=>s.id)));
  const selectedStudents = students.filter(s=>selected.has(s.id));
  const doPrint = (kind, list, name) => { if(!list.length) return; setPrintKind(kind); setPrintList(list); setPrintName(name); setPendingPrint(true); };

  const sidOf = s => s.student_id || s.admission_number || s.id;
  const schoolName = (school?.name || "School Name").toUpperCase();

  // ── Card designs ──
  const WaveFront = ({ s }) => (
    <div className="id-card" style={{ position:"relative", width:230, height:362, background:"#fff", borderRadius:12, border:`1px solid ${C.border}`, overflow:"hidden", boxShadow:"0 6px 20px rgba(0,0,0,.12)", fontFamily:"Sora,sans-serif", flexShrink:0 }}>
      <svg viewBox="0 0 230 70" width="230" height="70" style={{ position:"absolute", top:0, left:0 }}>
        <path d="M0,0 L230,0 L230,34 C150,66 70,14 0,46 Z" fill={C.navy}/>
        <path d="M0,0 L230,0 L230,26 C150,56 70,6 0,36 Z" fill={C.accent} opacity="0.9"/>
      </svg>
      <div style={{ position:"relative", padding:"9px 10px 0", display:"flex", alignItems:"center", justifyContent:"center", gap:7 }}>
        {school?.logo_url ? <img src={school.logo_url} alt="" style={{ height:34, width:34, objectFit:"contain" }}/> : <div style={{ height:30, width:30, borderRadius:6, background:"#ffffff33", border:"1px solid #ffffff66" }}/>}
        <div style={{ textAlign:"left", maxWidth:150 }}>
          <div style={{ fontSize:10.5, fontWeight:800, color:"#fff", lineHeight:1.05 }}>{schoolName}</div>
          {school?.address && <div style={{ fontSize:7, color:"#E8F6FF" }}>{school.address}</div>}
        </div>
      </div>
      <div style={{ textAlign:"center", marginTop:8 }}>
        <span style={{ background:C.coral, color:"#fff", fontSize:9, fontWeight:800, letterSpacing:".6px", padding:"2px 12px", borderRadius:10 }}>IDENTITY CARD</span>
      </div>
      <div style={{ display:"flex", justifyContent:"center", marginTop:9 }}>
        <div style={{ width:84, height:96, borderRadius:8, border:`2px solid ${C.navy}`, overflow:"hidden", background:"#F1F5F9", display:"flex", alignItems:"center", justifyContent:"center" }}>
          {s.photo_url ? <img src={s.photo_url} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/> : <span style={{ fontSize:26, fontWeight:800, color:C.navy }}>{s.avatar}</span>}
        </div>
      </div>
      <div style={{ textAlign:"center", marginTop:7, padding:"0 10px" }}>
        <div style={{ fontSize:12.5, fontWeight:800, color:C.navy, lineHeight:1.15 }}>{(s.name||"").toUpperCase()}</div>
        <div style={{ fontSize:10, fontWeight:800, color:C.coral, marginTop:2 }}>STUDENT{className?` · ${className.toUpperCase()}`:""}</div>
        <div style={{ fontSize:9, color:C.textMid, marginTop:2 }}>ID: {sidOf(s)}</div>
      </div>
      <div style={{ position:"absolute", bottom:50, left:0, right:0, display:"flex", justifyContent:"space-between", alignItems:"flex-end", padding:"0 14px" }}>
        <div style={{ width:72, borderTop:`1px solid ${C.navy}`, fontSize:7, color:C.textMid, paddingTop:2, textAlign:"center" }}>Holder's Signature</div>
        {qrMap[s.id] && <img src={qrMap[s.id]} alt="QR" style={{ width:50, height:50 }}/>}
      </div>
      <svg viewBox="0 0 230 54" width="230" height="54" style={{ position:"absolute", bottom:0, left:0 }}>
        <path d="M0,24 C60,4 150,46 230,14 L230,54 L0,54 Z" fill={C.accent} opacity="0.9"/>
        <path d="M0,34 C70,14 150,50 230,24 L230,54 L0,54 Z" fill={C.navy}/>
      </svg>
      {session && <div style={{ position:"absolute", bottom:5, left:0, right:0, textAlign:"center", color:"#fff", fontSize:7.5, fontWeight:600 }}>Academic Session: {session}</div>}
    </div>
  );
  const WaveBack = ({ s }) => (
    <div className="id-card" style={{ width:230, height:362, background:"#fff", borderRadius:12, border:`1px solid ${C.border}`, overflow:"hidden", boxShadow:"0 6px 20px rgba(0,0,0,.12)", fontFamily:"Sora,sans-serif", position:"relative", display:"flex", flexDirection:"column", flexShrink:0 }}>
      <div style={{ background:C.navy, color:"#fff", textAlign:"center", padding:"10px 10px" }}>
        <div style={{ fontSize:10.5, fontWeight:800 }}>{schoolName}</div>
        {school?.address && <div style={{ fontSize:7.5, color:"#E8F6FF", marginTop:2 }}>{school.address}</div>}
      </div>
      <div style={{ padding:"12px 14px", fontSize:9, color:C.textMid, flex:1, textAlign:"center" }}>
        {school?.email && <div>Email: {school.email}</div>}
        {school?.phone && <div style={{ marginBottom:6 }}>Tel: {school.phone}</div>}
        <div style={{ lineHeight:1.6, marginTop:14 }}>If found, please return to the above address, or the nearest police station.</div>
        <div style={{ fontSize:8, color:C.textMuted, marginTop:10 }}>ID: {sidOf(s)}</div>
        <div style={{ marginTop:28, display:"flex", justifyContent:"center" }}>
          <div style={{ width:130, borderTop:`1px solid ${C.navy}`, paddingTop:3, fontSize:8 }}>Authorised Signature</div>
        </div>
      </div>
      <svg viewBox="0 0 230 48" width="230" height="48" style={{ display:"block" }}>
        <path d="M0,22 C60,2 150,42 230,12 L230,48 L0,48 Z" fill={C.accent} opacity="0.9"/>
        <path d="M0,32 C70,12 150,48 230,22 L230,48 L0,48 Z" fill={C.navy}/>
      </svg>
    </div>
  );
  const Classic = ({ s }) => (
    <div className="id-card" style={{ width:340, height:206, borderRadius:14, background:`linear-gradient(135deg,${C.navy} 0%,${C.navyMid} 100%)`, padding:"14px 16px", display:"flex", flexDirection:"column", justifyContent:"space-between", boxShadow:"0 8px 28px rgba(0,0,0,.25)", position:"relative", overflow:"hidden", fontFamily:"Sora,sans-serif", flexShrink:0 }}>
      <div style={{ position:"absolute", top:-20, right:-20, width:100, height:100, borderRadius:"50%", background:C.accent+"18" }}/>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:8 }}>
        <div style={{ display:"flex", gap:8, alignItems:"center" }}>
          {school?.logo_url && <img src={school.logo_url} alt="" style={{ height:30, width:30, objectFit:"contain" }}/>}
          <div><div style={{ color:"#fff", fontSize:11, fontWeight:800, lineHeight:1.1 }}>{schoolName}</div>{school?.address && <div style={{ color:"#8DA4C0", fontSize:8 }}>{school.address}</div>}</div>
        </div>
        <div style={{ background:C.accent, borderRadius:6, padding:"3px 8px", fontSize:9, fontWeight:700, color:C.navy }}>STUDENT</div>
      </div>
      <div style={{ display:"flex", gap:12, alignItems:"center" }}>
        <div style={{ width:56, height:56, borderRadius:8, background:"#F1F5F9", border:`2px solid ${C.accent}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, fontWeight:800, color:C.navy, overflow:"hidden", flexShrink:0 }}>{s.photo_url ? <img src={s.photo_url} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/> : s.avatar}</div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ color:"#fff", fontSize:14, fontWeight:800 }}>{s.name}</div>
          <div style={{ color:"#8DA4C0", fontSize:10, marginTop:2 }}>{className}</div>
          <div style={{ color:"#8DA4C0", fontSize:10, marginTop:1 }}>ID: {sidOf(s)}</div>
        </div>
        {qrMap[s.id] && <img src={qrMap[s.id]} alt="QR" style={{ width:52, height:52, background:"#fff", borderRadius:6, padding:2 }}/>}
      </div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <div style={{ color:"#8DA4C0", fontSize:9 }}>{session?`Valid: ${session}`:""}</div>
        <div style={{ background:C.accent+"22", borderRadius:4, padding:"2px 7px", color:C.accent, fontSize:9, fontWeight:700 }}>OFFICIAL</div>
      </div>
    </div>
  );
  const CardFor = ({ s }) => design==="wave"
    ? <div style={{ display:"flex", gap:10, flexWrap:"wrap" }}><WaveFront s={s}/><WaveBack s={s}/></div>
    : <Classic s={s}/>;

  const CertDoc = ({ s }) => (
    <div className="id-card" style={{ width:620, maxWidth:"100%", background:"#fff", border:`3px solid ${C.navy}`, borderRadius:8, padding:"30px 36px", textAlign:"center", position:"relative", fontFamily:"'Georgia',serif", margin:"0 auto" }}>
      <div style={{ position:"absolute", inset:8, border:`1px solid ${C.accent}55`, borderRadius:4, pointerEvents:"none" }}/>
      {school?.logo_url && <img src={school.logo_url} alt="" style={{ height:54, objectFit:"contain", marginBottom:6 }}/>}
      <div style={{ fontSize:15, fontWeight:800, color:C.navy, letterSpacing:"1px" }}>{schoolName}</div>
      {school?.address && <div style={{ fontSize:10, color:C.textMuted, marginBottom:14 }}>{school.address}</div>}
      <div style={{ fontSize:17, fontWeight:700, color:C.navy, textTransform:"uppercase", letterSpacing:"1.5px", margin:"10px 0 18px" }}>Certificate of {certType}</div>
      <div style={{ fontSize:12, color:C.textMid }}>This is to certify that</div>
      <div style={{ fontSize:22, fontWeight:700, color:C.navy, margin:"8px 0", fontStyle:"italic" }}>{s.name}</div>
      <div style={{ fontSize:12, color:C.textMid, lineHeight:1.9, maxWidth:460, margin:"0 auto" }}>
        of {className||"the school"} has been awarded this certificate of {certType.toLowerCase()}{session?` for the ${session} academic session`:""}.
      </div>
      <div style={{ display:"flex", justifyContent:"space-around", marginTop:30 }}>
        <div style={{ borderTop:`1px solid ${C.navy}`, paddingTop:5, width:150, fontSize:11, color:C.textMid }}>Class Teacher</div>
        <div style={{ borderTop:`1px solid ${C.navy}`, paddingTop:5, width:150, fontSize:11, color:C.textMid }}>Head Teacher</div>
      </div>
    </div>
  );

  const AdmitCard = ({ s }) => (
    <div className="id-card" style={{ borderRadius:12, background:`linear-gradient(135deg,${C.navyMid} 0%,${C.navy} 100%)`, padding:"16px 18px", width:340, fontFamily:"Sora,sans-serif", flexShrink:0 }}>
      <div style={{ display:"flex", justifyContent:"space-between", marginBottom:10 }}>
        <div style={{ color:C.accent, fontSize:10, fontWeight:800, letterSpacing:"1px" }}>EXAM ADMIT CARD</div>
        <div style={{ color:"#8DA4C0", fontSize:9 }}>{session||""}</div>
      </div>
      <div style={{ display:"flex", gap:11, alignItems:"center", marginBottom:11 }}>
        {school?.logo_url ? <img src={school.logo_url} alt="" style={{ height:34, width:34, objectFit:"contain" }}/> : <Avatar initials={s.avatar} size={34} color={C.accent}/>}
        <div><div style={{ color:"#fff", fontSize:13, fontWeight:800 }}>{s.name}</div><div style={{ color:"#8DA4C0", fontSize:10 }}>{sidOf(s)} · {className}</div></div>
      </div>
      <div style={{ background:C.accent+"22", borderRadius:8, padding:"8px 11px" }}>
        <div style={{ color:C.accent, fontSize:11, fontWeight:700 }}>{admit.title || "Examination"}</div>
        <div style={{ color:"#8DA4C0", fontSize:10, marginTop:3 }}>
          {[admit.date && `Date: ${admit.date}`, admit.time && `Time: ${admit.time}`, admit.venue && `Venue: ${admit.venue}`].filter(Boolean).join(" · ") || "Set the exam details above"}
        </div>
      </div>
    </div>
  );

  const classSel = <Sel label="Class" value={classId} onChange={setClassId} options={classes.map(c=>({value:String(c.id),label:c.name}))} style={{ width:170 }}/>;
  const emptyNote = txt => <div style={{ padding:"34px", textAlign:"center", fontSize:12, color:C.textMuted }}>{txt}</div>;

  return (
    <div className="fi">
      <div className="no-print"><Tabs tabs={[{id:"idcards",label:"🪪 ID Cards"},{id:"certs",label:"🏆 Certificates"},{id:"admitcards",label:"📋 Admit Cards"},{id:"designs",label:"🎨 Designs"}]} active={tab} onChange={setTab}/></div>
      <div style={{ marginTop:16 }} className="no-print">

        {tab==="idcards" && (
          <div>
            <div style={{ display:"flex", gap:10, alignItems:"flex-end", flexWrap:"wrap", marginBottom:14 }}>
              {classSel}
              <Sel label="Design" value={design} onChange={setDesign} options={ID_DESIGNS.map(d=>({value:d.id,label:d.label}))} style={{ width:200 }}/>
              <div style={{ marginLeft:"auto", display:"flex", gap:8 }}>
                <Btn variant="secondary" size="sm" onClick={()=>doPrint("idcard", selectedStudents, `ID Cards - ${className}`)} disabled={selected.size===0}>🖨 Print Selected ({selected.size})</Btn>
                <Btn variant="primary" size="sm" onClick={()=>doPrint("idcard", students, `ID Cards - ${className}`)} disabled={students.length===0}>🖨 Print All</Btn>
              </div>
            </div>
            {students.length>0 && (
              <label style={{ display:"inline-flex", alignItems:"center", gap:7, fontSize:12, color:C.textMid, marginBottom:12, cursor:"pointer" }}>
                <input type="checkbox" checked={allSelected} onChange={toggleAll} style={{ width:15, height:15 }}/> Select all ({students.length})
              </label>
            )}
            <Card style={{ padding:16 }}>
              {loading ? emptyNote("Loading students…")
                : !classId ? emptyNote("Select a class.")
                : students.length===0 ? emptyNote("No students in this class.")
                : (
                <div style={{ display:"flex", flexWrap:"wrap", gap:18 }}>
                  {students.map(s=>(
                    <div key={s.id} style={{ border:selected.has(s.id)?`2px solid ${C.accent}`:`1px solid ${C.border}`, borderRadius:14, padding:10, background:selected.has(s.id)?C.accentLight:"#fff" }}>
                      <label style={{ display:"flex", alignItems:"center", gap:7, fontSize:11, color:C.textMid, marginBottom:8, cursor:"pointer" }}>
                        <input type="checkbox" checked={selected.has(s.id)} onChange={()=>toggle(s.id)} style={{ width:14, height:14 }}/> {s.name}
                      </label>
                      <CardFor s={s}/>
                      <div style={{ marginTop:8, textAlign:"right" }}>
                        <Btn size="sm" variant="secondary" onClick={()=>doPrint("idcard", [s], s.name)}>🖨 Print</Btn>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {tab==="certs" && (
          <div>
            <div style={{ display:"flex", gap:10, alignItems:"flex-end", flexWrap:"wrap", marginBottom:14 }}>
              {classSel}
              <Sel label="Certificate type" value={certType} onChange={setCertType} options={["Achievement","Completion","Graduation","Participation","Merit","Excellence"].map(t=>({value:t,label:t}))} style={{ width:190 }}/>
              <div style={{ marginLeft:"auto", display:"flex", gap:8 }}>
                <Btn variant="secondary" size="sm" onClick={()=>doPrint("cert", selectedStudents, `Certificates - ${className}`)} disabled={selected.size===0}>🖨 Print Selected ({selected.size})</Btn>
                <Btn variant="primary" size="sm" onClick={()=>doPrint("cert", students, `Certificates - ${className}`)} disabled={students.length===0}>🖨 Print All</Btn>
              </div>
            </div>
            {students.length>0 && (
              <label style={{ display:"inline-flex", alignItems:"center", gap:7, fontSize:12, color:C.textMid, marginBottom:12, cursor:"pointer" }}>
                <input type="checkbox" checked={allSelected} onChange={toggleAll} style={{ width:15, height:15 }}/> Select all ({students.length})
              </label>
            )}
            <Card style={{ padding:16 }}>
              {loading ? emptyNote("Loading…") : students.length===0 ? emptyNote(classId?"No students in this class.":"Select a class.")
                : (
                <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
                  {students.map(s=>(
                    <div key={s.id} style={{ display:"flex", gap:12, alignItems:"flex-start" }}>
                      <label style={{ paddingTop:40 }}><input type="checkbox" checked={selected.has(s.id)} onChange={()=>toggle(s.id)} style={{ width:15, height:15 }}/></label>
                      <CertDoc s={s}/>
                      <Btn size="sm" variant="secondary" onClick={()=>doPrint("cert",[s],s.name)} style={{ marginTop:40 }}>🖨 Print</Btn>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {tab==="admitcards" && (
          <div>
            <div style={{ display:"flex", gap:10, alignItems:"flex-end", flexWrap:"wrap", marginBottom:12 }}>
              {classSel}
              <Input label="Exam title" value={admit.title} onChange={v=>setAdmit(p=>({...p,title:v}))} placeholder="e.g. 2nd Term Examination" style={{ width:200 }}/>
              <Input label="Date" value={admit.date} onChange={v=>setAdmit(p=>({...p,date:v}))} type="date" style={{ width:150 }}/>
              <Input label="Time" value={admit.time} onChange={v=>setAdmit(p=>({...p,time:v}))} placeholder="9:00 AM" style={{ width:120 }}/>
              <Input label="Venue" value={admit.venue} onChange={v=>setAdmit(p=>({...p,venue:v}))} placeholder="Hall / Block" style={{ width:150 }}/>
              <div style={{ marginLeft:"auto" }}>
                <Btn variant="primary" size="sm" onClick={()=>doPrint("admit", students, `Admit Cards - ${className}`)} disabled={students.length===0}>🖨 Print All</Btn>
              </div>
            </div>
            <Card style={{ padding:16 }}>
              {loading ? emptyNote("Loading…") : students.length===0 ? emptyNote(classId?"No students in this class.":"Select a class.")
                : (
                <div style={{ display:"flex", flexWrap:"wrap", gap:14 }}>
                  {students.map(s=><AdmitCard key={s.id} s={s}/>)}
                </div>
              )}
            </Card>
          </div>
        )}

        {tab==="designs" && (
          <div>
            <div style={{ fontSize:12, color:C.textMuted, marginBottom:12 }}>Choose the default ID-card design. Cards use your school name, logo and address from Settings, with a QR code per student.</div>
            <div style={{ display:"flex", gap:18, flexWrap:"wrap" }}>
              {ID_DESIGNS.map(d=>{
                const sample = students[0] || { id:"sample", name:"Student Name", avatar:"SN", student_id:"ST-0001" };
                return (
                  <Card key={d.id} style={{ padding:16, border: design===d.id?`2px solid ${C.accent}`:`1px solid ${C.border}` }}>
                    <div style={{ fontSize:13, fontWeight:700, marginBottom:4 }}>{d.label} {design===d.id && <Badge color="green" size="sm">Selected</Badge>}</div>
                    <div style={{ transform:"scale(.9)", transformOrigin:"top left", marginBottom:8 }}>
                      {d.id==="wave" ? <div style={{ display:"flex", gap:10 }}><WaveFront s={sample}/><WaveBack s={sample}/></div> : <Classic s={sample}/>}
                    </div>
                    <Btn size="sm" variant={design===d.id?"secondary":"primary"} onClick={()=>{ setDesign(d.id); setTab("idcards"); }}>{design===d.id?"In use":"Use this design"}</Btn>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Print-only container — renders whatever was queued for printing */}
      <div className="print-only idprint">
        {printKind==="idcard" && printList.map(s => <CardFor key={s.id} s={s}/>)}
        {printKind==="cert"   && printList.map(s => <CertDoc key={s.id} s={s}/>)}
        {printKind==="admit"  && printList.map(s => <AdmitCard key={s.id} s={s}/>)}
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// 6. MULTI-BRANCH MANAGEMENT
// ═══════════════════════════════════════════════════════════════════════════════
const MultiBranch = () => {
  const [selected, setSelected] = useState(null);
  const metrics = { B001:{students:1284,staff:68,fees:"₦18.4M",attendance:"94%"}, B002:{students:890,staff:52,fees:"₦12.1M",attendance:"91%"}, B003:{students:640,staff:41,fees:"₦8.9M",attendance:"89%"} };

  return (
    <div className="fi">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
        <div>
          <div style={{fontSize:16,fontWeight:700}}>🏫 Multi-Branch Management</div>
          <div style={{fontSize:12,color:C.textMuted,marginTop:2}}>Centralized overview of all school branches</div>
        </div>
        <Btn variant="primary">+ Add Branch</Btn>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:13,marginBottom:20}}>
        <StatCard label="Total Branches" value={BRANCHES.length}                            color={C.sky}    icon="🏫"/>
        <StatCard label="Total Students" value={Object.values(metrics).reduce((a,m)=>a+m.students,0).toLocaleString()} color={C.accent} icon="👨‍🎓"/>
        <StatCard label="Total Staff"    value={Object.values(metrics).reduce((a,m)=>a+m.staff,0)}  color={C.purple} icon="👩‍🏫"/>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:14}}>
        {BRANCHES.map(b=>{
          const m=metrics[b.id];
          return(
            <Card key={b.id} onClick={()=>setSelected(b)} style={{borderLeft:`4px solid ${b.active?C.accent:C.border}`}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:13}}>
                <div style={{width:42,height:42,borderRadius:11,background:b.active?C.accentLight:"#F3F4F6",display:"flex",alignItems:"center",justifyContent:"center",fontSize:20}}>🏫</div>
                <Badge color={b.active?"green":"gray"}>{b.active?"Active":"Inactive"}</Badge>
              </div>
              <div style={{fontSize:14,fontWeight:700,marginBottom:3}}>{b.name}</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,marginTop:13}}>
                {[["Students",m.students],["Staff",m.staff],["Fees",m.fees],["Attendance",m.attendance]].map(([l,v])=>(
                  <div key={l} style={{padding:"9px 10px",borderRadius:8,background:"#F8FAFC"}}>
                    <div style={{fontSize:13,fontWeight:700}}>{v}</div><div style={{fontSize:9,color:C.textMuted}}>{l}</div>
                  </div>
                ))}
              </div>
              <div style={{display:"flex",gap:7,marginTop:13}}>
                <Btn size="sm" variant="secondary" style={{flex:1,justifyContent:"center"}}>Manage</Btn>
                <Btn size="sm" variant="ghost">⚙️</Btn>
              </div>
            </Card>
          );
        })}
      </div>

      {selected&&(
        <Modal title={selected.name} onClose={()=>setSelected(null)} width={500}>
          <div style={{display:"flex",flexDirection:"column",gap:11}}>
            {[["Branch ID",selected.id],["Branch Name",selected.name],["Status",selected.active?"Active":"Inactive"],["Students",metrics[selected.id].students],["Staff",metrics[selected.id].staff],["Fees Collected",metrics[selected.id].fees],["Attendance Rate",metrics[selected.id].attendance]].map(([k,v])=>(
              <div key={k} style={{display:"flex",justifyContent:"space-between",padding:"8px 0",borderBottom:`1px solid ${C.border}`,fontSize:13}}><span style={{color:C.textMuted}}>{k}</span><span style={{fontWeight:600}}>{v}</span></div>
            ))}
            <div style={{display:"flex",gap:9,justifyContent:"flex-end",marginTop:8}}>
              <Btn variant="secondary" onClick={()=>setSelected(null)}>Close</Btn>
              <Btn variant="primary">Open Branch Dashboard</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// 7. SCHOOL WEBSITE & CMS
// ═══════════════════════════════════════════════════════════════════════════════
const SchoolCMS = () => {
  const [tab, setTab] = useState("overview");
  const [postModal, setPostModal] = useState(false);

  const posts = [
    {id:"P001",title:"End of Term Examination Schedule Released",type:"Announcement",date:"2026-05-18",status:"Published",views:284},
    {id:"P002",title:"Inter-House Sports Day — Results & Photos",type:"News",         date:"2026-05-15",status:"Published",views:512},
    {id:"P003",title:"2026/2027 Admission Now Open",            type:"Admission",     date:"2026-05-10",status:"Published",views:1240},
    {id:"P004",title:"Staff Professional Development Day",      type:"Event",         date:"2026-05-05",status:"Draft",    views:0},
  ];
  const events = [
    {id:"E001",title:"End of Term Exams",    date:"Jun 15-20, 2026",type:"Academic",category:"Exam"},
    {id:"E002",title:"Prize Giving Day",     date:"Jul 5, 2026",    type:"Social",   category:"Ceremony"},
    {id:"E003",title:"New Session Resumption",date:"Sep 8, 2026",   type:"Academic", category:"Resumption"},
    {id:"E004",title:"Parent-Teacher Meeting",date:"Oct 12, 2026",  type:"Meeting",  category:"Meeting"},
  ];

  return (
    <div className="fi">
      <div style={{display:"flex",gap:12,alignItems:"center",padding:"12px 18px",background:`linear-gradient(135deg,${C.navy} 0%,${C.navyMid} 100%)`,borderRadius:12,marginBottom:18,border:`1px solid ${C.accent}30`}}>
        <div style={{width:40,height:40,borderRadius:10,background:C.accent+"22",border:`2px solid ${C.accent}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20}}>🌐</div>
        <div><div style={{color:"#fff",fontSize:14,fontWeight:700}}>School Website & CMS</div><div style={{color:"#8DA4C0",fontSize:11,marginTop:2}}>Manage your school's public-facing content, news and events</div></div>
        <div style={{marginLeft:"auto",display:"flex",gap:9}}><Btn variant="secondary" size="sm">🌐 View Website</Btn><Btn variant="primary" size="sm">+ New Post</Btn></div>
      </div>

      <Tabs tabs={[{id:"overview",label:"📊 Overview"},{id:"posts",label:"📰 News & Announcements"},{id:"events",label:"📅 Events"},{id:"gallery",label:"📷 Gallery"},{id:"pages",label:"📄 Pages"}]} active={tab} onChange={setTab}/>
      <div style={{marginTop:16}}>

        {tab==="overview" && (
          <div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12,marginBottom:16}}>
              <StatCard label="Total Posts"   value={posts.length}                           color={C.sky}    icon="📝"/>
              <StatCard label="Published"     value={posts.filter(p=>p.status==="Published").length} color={C.accent} icon="✅"/>
              <StatCard label="Total Views"   value={posts.reduce((a,p)=>a+p.views,0).toLocaleString()} color={C.purple} icon="👁"/>
              <StatCard label="Upcoming Events" value={events.length}                        color={C.amber}  icon="📅"/>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
              <Card>
                <div style={{fontSize:13,fontWeight:700,marginBottom:12}}>📰 Recent Posts</div>
                {posts.slice(0,3).map(p=>(
                  <div key={p.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0",borderBottom:`1px solid ${C.border}`}}>
                    <div><div style={{fontSize:12,fontWeight:600}}>{p.title}</div><div style={{fontSize:10,color:C.textMuted}}>{p.date} · {p.views} views</div></div>
                    <Badge color={p.status==="Published"?"green":"amber"} size="sm">{p.status}</Badge>
                  </div>
                ))}
              </Card>
              <Card>
                <div style={{fontSize:13,fontWeight:700,marginBottom:12}}>📅 Upcoming Events</div>
                {events.map(e=>(
                  <div key={e.id} style={{display:"flex",gap:10,alignItems:"center",padding:"8px 0",borderBottom:`1px solid ${C.border}`}}>
                    <div style={{width:36,height:36,borderRadius:8,background:C.accentLight,display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,flexShrink:0}}>📅</div>
                    <div><div style={{fontSize:12,fontWeight:600}}>{e.title}</div><div style={{fontSize:10,color:C.textMuted}}>{e.date}</div></div>
                  </div>
                ))}
              </Card>
            </div>
          </div>
        )}

        {tab==="posts" && (
          <div>
            <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginBottom:14}}>
              <Btn variant="primary" onClick={()=>setPostModal(true)}>+ New Post</Btn>
            </div>
            <Card style={{padding:0}}>
              <table style={{width:"100%",borderCollapse:"collapse"}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["Title","Type","Date","Views","Status","Actions"].map(h=><th key={h} style={{padding:"10px 13px",textAlign:"left",fontSize:10,fontWeight:700,color:C.textMuted,textTransform:"uppercase"}}>{h}</th>)}</tr></thead>
                <tbody>
                  {posts.map(p=>(
                    <tr key={p.id} style={{borderBottom:`1px solid ${C.border}`}} onMouseEnter={e=>e.currentTarget.style.background="#F8FAFC"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                      <td style={{padding:"10px 13px",fontSize:13,fontWeight:600,maxWidth:280}}>{p.title}</td>
                      <td style={{padding:"10px 13px"}}><Badge color={p.type==="Announcement"?"blue":p.type==="News"?"teal":p.type==="Admission"?"purple":"orange"} size="sm">{p.type}</Badge></td>
                      <td style={{padding:"10px 13px",fontSize:11,color:C.textMuted}}>{p.date}</td>
                      <td style={{padding:"10px 13px",fontSize:12,fontWeight:600}}>{p.views.toLocaleString()}</td>
                      <td style={{padding:"10px 13px"}}><Badge color={p.status==="Published"?"green":"amber"} size="sm">{p.status}</Badge></td>
                      <td style={{padding:"10px 13px"}}><div style={{display:"flex",gap:6}}><Btn size="sm" variant="ghost">✏️</Btn><Btn size="sm" variant="ghost">🗑</Btn></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        )}

        {tab==="events" && (
          <div>
            <div style={{display:"flex",justifyContent:"flex-end",marginBottom:14}}><Btn variant="primary">+ Add Event</Btn></div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:12}}>
              {events.map(e=>(
                <Card key={e.id} style={{display:"flex",gap:12,alignItems:"center"}}>
                  <div style={{width:48,height:48,borderRadius:11,background:C.accentLight,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,flexShrink:0}}>📅</div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:13,fontWeight:700}}>{e.title}</div>
                    <div style={{fontSize:11,color:C.textMuted,marginTop:3}}>{e.date}</div>
                  </div>
                  <div style={{display:"flex",flexDirection:"column",gap:5,alignItems:"flex-end"}}>
                    <Badge color={e.type==="Academic"?"blue":"green"} size="sm">{e.category}</Badge>
                    <Btn size="sm" variant="ghost">✏️ Edit</Btn>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {tab==="gallery" && (
          <div>
            <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginBottom:14}}>
              <Btn variant="secondary">📁 New Album</Btn>
              <Btn variant="primary">📎 Upload Photos</Btn>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10}}>
              {["Inter-House Sports 2026","Prize Giving Day 2025","WAEC Valedictory","Cultural Day 2025","Science Fair","New Students Orientation"].map((album,i)=>(
                <Card key={album} style={{padding:"12px 14px",cursor:"pointer",textAlign:"center"}}>
                  <div style={{width:"100%",height:80,borderRadius:9,background:[C.sky,C.accent,C.amber,C.purple,C.coral,C.teal][i%6]+"22",display:"flex",alignItems:"center",justifyContent:"center",fontSize:30,marginBottom:9}}>📷</div>
                  <div style={{fontSize:12,fontWeight:700,lineHeight:1.3}}>{album}</div>
                  <div style={{fontSize:10,color:C.textMuted,marginTop:3}}>{8+i*3} photos</div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {tab==="pages" && (
          <div>
            <div style={{display:"flex",flexDirection:"column",gap:10}}>
              {[["🏠","Home","Published","Edit the school homepage, hero image and intro text"],["ℹ️","About Us","Published","School history, mission, vision and values"],["👨‍🏫","Staff Directory","Published","List of teachers and admin staff"],["📞","Contact","Published","Contact form, address, map embed"],["🎓","Admissions","Published","Admission requirements and online form link"],["📖","Academics","Draft","Curriculum, timetable and academic policy"]].map(([ic,page,status,desc])=>(
                <Card key={page} style={{display:"flex",gap:12,alignItems:"center"}}>
                  <div style={{width:38,height:38,borderRadius:9,background:C.navyMid,display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,flexShrink:0}}>{ic}</div>
                  <div style={{flex:1}}><div style={{fontSize:13,fontWeight:700}}>{page}</div><div style={{fontSize:11,color:C.textMuted,marginTop:2}}>{desc}</div></div>
                  <Badge color={status==="Published"?"green":"amber"} size="sm">{status}</Badge>
                  <Btn size="sm" variant="secondary">✏️ Edit</Btn>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>

      {postModal&&<Modal title="+ New Post" onClose={()=>setPostModal(false)} width={540}>
        <div style={{display:"flex",flexDirection:"column",gap:12}}>
          <Input label="Title" value="" onChange={()=>{}} placeholder="Post title…"/>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            <Sel label="Type" value="Announcement" onChange={()=>{}} options={["Announcement","News","Event","Admission","Alert"].map(t=>({value:t,label:t}))}/>
            <Sel label="Visibility" value="public" onChange={()=>{}} options={[{value:"public",label:"Public (Website)"},{value:"internal",label:"Internal Only"},{value:"parents",label:"Parents Only"}]}/>
          </div>
          <div><label style={{fontSize:11,fontWeight:700,color:C.textMid,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>Content</label><textarea placeholder="Write your post content here…" style={{width:"100%",padding:"9px 11px",borderRadius:8,border:`1px solid ${C.border}`,fontSize:13,minHeight:100,resize:"vertical",outline:"none",fontFamily:"Sora,sans-serif"}} onFocus={e=>e.target.style.borderColor=C.accent} onBlur={e=>e.target.style.borderColor=C.border}/></div>
          <div style={{display:"flex",gap:9,justifyContent:"flex-end"}}><Btn variant="secondary" onClick={()=>setPostModal(false)}>Save Draft</Btn><Btn variant="primary" onClick={()=>setPostModal(false)}>🚀 Publish</Btn></div>
        </div>
      </Modal>}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// 8. HR MODULE EXTRAS — Leave Management, Staff Attendance, Payslips
// ═══════════════════════════════════════════════════════════════════════════════
const HR_MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const ATT_OPTS = [["present","Present",C.accent],["absent","Absent",C.coral],["late","Late",C.amber],["leave","Leave",C.sky],["holiday","Holiday",C.purple]];

const HRModule = () => {
  const now = new Date();
  const [tab, setTab]       = useState("attendance");
  const [staff, setStaff]   = useState([]);           // staff list for dropdowns
  const [toast, setToast]   = useState("");
  const flash = m => { setToast(m); setTimeout(() => setToast(""), 2800); };
  const naira = n => "₦" + Number(n || 0).toLocaleString();

  // Attendance
  const [attDate, setAttDate] = useState(now.toISOString().slice(0,10));
  const [attRows, setAttRows] = useState([]);
  const [att, setAtt]         = useState({});          // staff_id -> status
  const [attSaving, setAttSaving] = useState(false);
  // Leave
  const [leaves, setLeaves]   = useState([]);
  const [leaveModal, setLeaveModal] = useState(false);
  // Payroll
  const [month, setMonth]     = useState(now.getMonth()+1);
  const [year, setYear]       = useState(now.getFullYear());
  const [payrows, setPayrows] = useState([]);
  const [payModal, setPayModal] = useState(null);      // {} = new, row = edit

  useEffect(() => { getStaff().then(r => setStaff(arrOf(r))).catch(()=>setStaff([])); }, []);

  const loadAtt = (d) => getStaffAttendance(d).then(r => {
    const data = r?.data ?? r; const rows = data?.staff || [];
    setAttRows(rows);
    const m = {}; rows.forEach(s => { if (s.status) m[s.staff_id] = s.status; });
    setAtt(m);
  }).catch(()=>{ setAttRows([]); setAtt({}); });
  const loadLeave = () => getLeave().then(r => setLeaves(arrOf(r))).catch(()=>setLeaves([]));
  const loadPay   = (mo,yr) => getHrPayroll(mo,yr).then(r => setPayrows(arrOf(r))).catch(()=>setPayrows([]));

  useEffect(() => { if (tab==="attendance") loadAtt(attDate); }, [tab, attDate]);
  useEffect(() => { if (tab==="leave") loadLeave(); }, [tab]);
  useEffect(() => { if (tab==="payslips") loadPay(month, year); }, [tab, month, year]);

  const saveAtt = async () => {
    setAttSaving(true);
    try {
      const records = attRows.map(s => ({ staff_id: s.staff_id, status: att[s.staff_id] || "present" }));
      await apiSaveStaffAttendance(attDate, records);
      flash("Attendance saved.");
    } catch (e) { flash(e?.message || e?.data?.message || "Could not save."); }
    finally { setAttSaving(false); }
  };
  const decide = async (l, status) => {
    try { await decideLeave(l.id, status); flash(`Leave ${status}.`); loadLeave(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not update."); }
  };
  const markPaid = async (p) => {
    try { await markPayrollPaid(p.id); flash("Marked paid."); loadPay(month, year); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not update."); }
  };

  const PayslipCard = ({ p }) => {
    const gross = Number(p.basic)+Number(p.housing)+Number(p.transport);
    const net = Number(p.net_pay ?? (gross - Number(p.deductions)));
    return (
      <div style={{border:`1px solid ${C.border}`,borderRadius:12,overflow:"hidden"}}>
        <div style={{background:C.navy,padding:"14px 18px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div><div style={{color:"#fff",fontSize:13,fontWeight:700}}>{p.first_name} {p.last_name}</div><div style={{color:"#8DA4C0",fontSize:11,marginTop:2}}>{p.designation||p.department||"Staff"} · {HR_MONTHS[month-1]} {year}</div></div>
          <div style={{textAlign:"right"}}><div style={{color:C.accent,fontSize:18,fontWeight:700}}>{naira(net)}</div><Badge color={p.status==="paid"?"green":"amber"} size="sm">{p.status==="paid"?"Paid":"Pending"}</Badge></div>
        </div>
        <div style={{padding:"12px 18px",background:"#F8FAFC"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            <div>
              <div style={{fontSize:10,fontWeight:700,color:C.accentDark,marginBottom:6,textTransform:"uppercase"}}>Earnings</div>
              {[["Basic Salary",p.basic],["Housing",p.housing],["Transport",p.transport]].map(([l,v])=>(
                <div key={l} style={{display:"flex",justifyContent:"space-between",fontSize:12,padding:"4px 0",borderBottom:`1px solid ${C.border}`}}><span style={{color:C.textMid}}>{l}</span><span style={{fontWeight:600}}>{naira(v)}</span></div>
              ))}
              <div style={{display:"flex",justifyContent:"space-between",fontSize:13,fontWeight:700,padding:"6px 0",color:C.accentDark}}><span>Gross</span><span>{naira(gross)}</span></div>
            </div>
            <div>
              <div style={{fontSize:10,fontWeight:700,color:C.coral,marginBottom:6,textTransform:"uppercase"}}>Deductions</div>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:12,padding:"4px 0",borderBottom:`1px solid ${C.border}`}}><span style={{color:C.textMid}}>Total deductions</span><span style={{fontWeight:600,color:C.coral}}>{naira(p.deductions)}</span></div>
              {p.bank_name && <div style={{fontSize:11,color:C.textMuted,marginTop:8}}>{p.bank_name} · {p.account_number||"—"}</div>}
            </div>
          </div>
          <div style={{marginTop:10,padding:"10px 12px",borderRadius:9,background:C.accentLight,display:"flex",justifyContent:"space-between"}}>
            <span style={{fontSize:13,fontWeight:700}}>NET PAY</span>
            <span style={{fontSize:16,fontWeight:700,color:C.accentDark}}>{naira(net)}</span>
          </div>
          <div style={{display:"flex",gap:7,justifyContent:"flex-end",marginTop:9}}>
            <Btn size="sm" variant="ghost" onClick={()=>setPayModal(p)}>✏️ Edit</Btn>
            {p.status!=="paid" && <Btn size="sm" variant="primary" onClick={()=>markPaid(p)}>Mark Paid</Btn>}
          </div>
        </div>
      </div>
    );
  };

  const leaveColor = t => /medical/i.test(t)?"red":/annual/i.test(t)?"blue":/maternity|paternity/i.test(t)?"pink":/study/i.test(t)?"purple":"amber";

  return (
    <div className="fi">
      <Tabs tabs={[{id:"attendance",label:"⏱ Staff Attendance"},{id:"leave",label:"🏖 Leave Management"},{id:"payslips",label:"💰 Payslips"}]} active={tab} onChange={setTab}/>
      <div style={{marginTop:16}}>

        {tab==="attendance" && (
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14,flexWrap:"wrap",gap:10}}>
              <Input label="" value={attDate} onChange={setAttDate} type="date" style={{width:170}}/>
              <Btn variant="primary" size="sm" onClick={saveAtt} disabled={attSaving||attRows.length===0}>{attSaving?"Saving…":"💾 Save Attendance"}</Btn>
            </div>
            {attRows.length===0 ? (
              <Card style={{textAlign:"center",padding:"40px 16px",color:C.textMid}}>No staff found. Add staff first.</Card>
            ) : (
            <Card style={{padding:0}}>
              {attRows.map(s=>(
                <div key={s.staff_id} style={{display:"flex",alignItems:"center",gap:12,padding:"11px 18px",borderBottom:`1px solid ${C.border}`,flexWrap:"wrap"}}>
                  <Avatar initials={`${(s.first_name||" ")[0]||""}${(s.last_name||" ")[0]||""}`} size={32} color={C.sky}/>
                  <div style={{flex:1,minWidth:140}}><div style={{fontSize:13,fontWeight:600}}>{s.first_name} {s.last_name}</div><div style={{fontSize:11,color:C.textMuted}}>{s.designation||s.department||s.staff_code}</div></div>
                  <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
                    {ATT_OPTS.map(([v,l,c])=>{const on=(att[s.staff_id]||"present")===v;return(
                      <button key={v} onClick={()=>setAtt(p=>({...p,[s.staff_id]:v}))} style={{padding:"5px 11px",borderRadius:7,border:`1.5px solid ${on?c:C.border}`,background:on?c+"18":"transparent",fontSize:11,fontWeight:600,cursor:"pointer",color:on?c:C.textMid}}>{l}</button>
                    );})}
                  </div>
                </div>
              ))}
            </Card>
            )}
          </div>
        )}

        {tab==="leave" && (
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14,flexWrap:"wrap",gap:10}}>
              <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:11,flex:1,maxWidth:420}}>
                <StatCard label="Pending"  value={leaves.filter(l=>l.status==="pending").length}  color={C.amber}  icon="⏳"/>
                <StatCard label="Approved" value={leaves.filter(l=>l.status==="approved").length} color={C.accent} icon="✅"/>
                <StatCard label="Rejected" value={leaves.filter(l=>l.status==="rejected").length} color={C.coral} icon="✗"/>
              </div>
              <Btn variant="primary" onClick={()=>setLeaveModal(true)}>+ Request Leave</Btn>
            </div>
            {leaves.length===0 ? (
              <Card style={{textAlign:"center",padding:"40px 16px",color:C.textMid}}>No leave requests yet.</Card>
            ) : (
            <Card style={{padding:0,overflowX:"auto"}}>
              <table style={{width:"100%",borderCollapse:"collapse"}}>
                <thead><tr style={{background:"#F8FAFC"}}>{["Staff","Leave Type","From","To","Days","Status","Action"].map(h=><th key={h} style={{padding:"10px 13px",textAlign:"left",fontSize:10,fontWeight:700,color:C.textMuted,textTransform:"uppercase"}}>{h}</th>)}</tr></thead>
                <tbody>
                  {leaves.map(l=>(
                    <tr key={l.id} style={{borderBottom:`1px solid ${C.border}`}}>
                      <td style={{padding:"10px 13px",fontSize:13,fontWeight:600}}>{l.first_name} {l.last_name}</td>
                      <td style={{padding:"10px 13px"}}><Badge color={leaveColor(l.type)} size="sm">{l.type}</Badge></td>
                      <td style={{padding:"10px 13px",fontSize:12,color:C.textMuted}}>{l.from_date}</td>
                      <td style={{padding:"10px 13px",fontSize:12,color:C.textMuted}}>{l.to_date}</td>
                      <td style={{padding:"10px 13px",fontSize:13,fontWeight:700}}>{l.days}</td>
                      <td style={{padding:"10px 13px"}}><Badge color={l.status==="approved"?"green":l.status==="rejected"?"red":"amber"} size="sm">{l.status}</Badge></td>
                      <td style={{padding:"10px 13px"}}>
                        {l.status==="pending"
                          ? <div style={{display:"flex",gap:5}}><Btn size="sm" variant="primary" onClick={()=>decide(l,"approved")}>✅</Btn><Btn size="sm" variant="danger" onClick={()=>decide(l,"rejected")}>✗</Btn></div>
                          : <span style={{fontSize:11,color:C.textMuted}}>{l.approver_first?`by ${l.approver_first}`:"—"}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            )}
          </div>
        )}

        {tab==="payslips" && (
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16,flexWrap:"wrap",gap:10}}>
              <div style={{display:"flex",gap:8}}>
                <Sel value={String(month)} onChange={v=>setMonth(Number(v))} options={HR_MONTHS.map((m,i)=>({value:String(i+1),label:m}))} style={{width:150}}/>
                <Sel value={String(year)} onChange={v=>setYear(Number(v))} options={[0,1,2].map(d=>now.getFullYear()-d).map(y=>({value:String(y),label:String(y)}))} style={{width:110}}/>
              </div>
              <Btn variant="primary" onClick={()=>setPayModal({})} disabled={staff.length===0}>+ Generate Payslip</Btn>
            </div>
            {payrows.length===0 ? (
              <Card style={{textAlign:"center",padding:"44px 16px"}}><div style={{fontSize:30,marginBottom:8}}>💰</div><div style={{fontSize:14,fontWeight:700,marginBottom:4}}>No payslips for {HR_MONTHS[month-1]} {year}</div><div style={{fontSize:12,color:C.textMid}}>Click "Generate Payslip" to add one.</div></Card>
            ) : (
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(320px,1fr))",gap:14}}>
              {payrows.map(p=><PayslipCard key={p.id} p={p}/>)}
            </div>
            )}
          </div>
        )}
      </div>

      {leaveModal && <LeaveModal staff={staff} onClose={()=>setLeaveModal(false)} onDone={()=>{setLeaveModal(false); loadLeave();}} flash={flash}/>}
      {payModal && <PayslipModal row={payModal} staff={staff} month={month} year={year} onClose={()=>setPayModal(null)} onDone={()=>{setPayModal(null); loadPay(month,year);}} flash={flash}/>}
      {toast && <div style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600}}>{toast}</div>}
    </div>
  );
};

const LeaveModal = ({ staff, onClose, onDone, flash }) => {
  const [f, setF] = useState({ staff_id:"", type:"Annual Leave", from_date:"", to_date:"", reason:"" });
  const [saving, setSaving] = useState(false);
  const set = k => v => setF(p => ({ ...p, [k]: v }));
  const submit = async () => {
    if (!f.staff_id || !f.from_date || !f.to_date) { flash("Staff and dates are required."); return; }
    setSaving(true);
    try { await requestLeave({ ...f, staff_id:Number(f.staff_id) }); flash("Leave requested."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not submit."); setSaving(false); }
  };
  return (
    <Modal title="📝 Leave Request" onClose={saving?()=>{}:onClose} width={480}>
      <div style={{display:"flex",flexDirection:"column",gap:12}}>
        <Sel label="Staff Member" value={f.staff_id} onChange={set("staff_id")} options={[{value:"",label:"Select staff…"},...staff.map(s=>({value:String(s.id),label:`${s.first_name} ${s.last_name}`}))]}/>
        <Sel label="Leave Type" value={f.type} onChange={set("type")} options={["Annual Leave","Medical Leave","Maternity Leave","Paternity Leave","Casual Leave","Study Leave"].map(t=>({value:t,label:t}))}/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
          <Input label="From Date" value={f.from_date} onChange={set("from_date")} type="date"/>
          <Input label="To Date"   value={f.to_date}   onChange={set("to_date")}   type="date"/>
        </div>
        <Input label="Reason" value={f.reason} onChange={set("reason")} placeholder="Brief reason (optional)"/>
        <div style={{display:"flex",gap:9,justifyContent:"flex-end"}}><Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn><Btn variant="primary" onClick={submit} disabled={saving}>{saving?"Submitting…":"Submit Request"}</Btn></div>
      </div>
    </Modal>
  );
};

const PayslipModal = ({ row, staff, month, year, onClose, onDone, flash }) => {
  const isEdit = !!row.id;
  const [f, setF] = useState({
    staff_id: row.staff_id?String(row.staff_id):"",
    basic: row.basic!=null?String(row.basic):"", housing: row.housing!=null?String(row.housing):"",
    transport: row.transport!=null?String(row.transport):"", deductions: row.deductions!=null?String(row.deductions):"",
  });
  const [saving, setSaving] = useState(false);
  const set = k => v => setF(p => ({ ...p, [k]: v }));
  const net = (Number(f.basic||0)+Number(f.housing||0)+Number(f.transport||0)-Number(f.deductions||0));
  const submit = async () => {
    if (!f.staff_id) { flash("Pick a staff member."); return; }
    setSaving(true);
    try {
      await savePayroll({ staff_id:Number(f.staff_id), month, year, basic:Number(f.basic||0), housing:Number(f.housing||0), transport:Number(f.transport||0), deductions:Number(f.deductions||0) });
      flash("Payslip saved."); onDone();
    } catch (e) { flash(e?.message || e?.data?.message || "Could not save."); setSaving(false); }
  };
  return (
    <Modal title={isEdit?"Edit Payslip":"Generate Payslip"} onClose={saving?()=>{}:onClose} width={500}>
      <div style={{fontSize:12,color:C.textMuted,marginBottom:12}}>For {HR_MONTHS[month-1]} {year}</div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
        <div style={{gridColumn:"1 / -1"}}>
          <Sel label="Staff Member" value={f.staff_id} onChange={set("staff_id")} disabled={isEdit}
               options={[{value:"",label:"Select staff…"},...staff.map(s=>({value:String(s.id),label:`${s.first_name} ${s.last_name}`}))]}/>
        </div>
        <Input label="Basic (₦)" value={f.basic} onChange={set("basic")} type="number"/>
        <Input label="Housing (₦)" value={f.housing} onChange={set("housing")} type="number"/>
        <Input label="Transport (₦)" value={f.transport} onChange={set("transport")} type="number"/>
        <Input label="Deductions (₦)" value={f.deductions} onChange={set("deductions")} type="number"/>
      </div>
      <div style={{marginTop:14,padding:"10px 14px",borderRadius:9,background:C.accentLight,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span style={{fontSize:13,fontWeight:700}}>Net Pay</span>
        <span style={{fontSize:16,fontWeight:700,color:C.accentDark}}>₦{net.toLocaleString()}</span>
      </div>
      <div style={{display:"flex",gap:9,justifyContent:"flex-end",marginTop:16}}><Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn><Btn variant="primary" onClick={submit} disabled={saving}>{saving?"Saving…":"Save Payslip"}</Btn></div>
    </Modal>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// 9. ONLINE LEARNING — Virtual Classes, Recorded Lectures, Online Assignments
// ═══════════════════════════════════════════════════════════════════════════════
const OnlineLearning = () => {
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState("");
  const [subjects, setSubjects] = useState([]);
  const [termId, setTermId]   = useState(null);
  const [list, setList]       = useState([]);
  const [loading, setLoading] = useState(false);
  const [modal, setModal]     = useState(null);   // {} = new, obj = edit
  const [subView, setSubView] = useState(null);    // { assignment, submissions }
  const [toast, setToast]     = useState("");
  const flash = m => { setToast(m); setTimeout(() => setToast(""), 2600); };

  useEffect(() => {
    getClasses().then(r => { const cs = arrOf(r); setClasses(cs); setClassId(p => p || (cs[0] ? String(cs[0].id) : "")); }).catch(()=>{});
    getSubjects().then(r => setSubjects(arrOf(r))).catch(()=>{});
    getTerms().then(r => { const ts = arrOf(r); const cur = ts.find(t=>t.is_current)||ts[0]; setTermId(cur?.id ?? null); }).catch(()=>{});
  }, []);

  const load = (cid) => { if (!cid) { setList([]); return; } setLoading(true); getAssignments(cid).then(r => setList(arrOf(r))).catch(()=>setList([])).finally(()=>setLoading(false)); };
  useEffect(() => { if (classId) load(classId); }, [classId]);

  const remove = async (a) => {
    if (!window.confirm(`Delete "${a.title}"? Student submissions will be removed.`)) return;
    try { await deleteAssignment(a.id); flash("Assignment deleted."); load(classId); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not delete."); }
  };
  const openSubs = async (a) => {
    try { const r = await getAssignmentSubmissions(a.id); setSubView(r?.data ?? r); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not load submissions."); }
  };
  const dueBadge = (d) => {
    if (!d) return null;
    const over = new Date(d) < new Date(new Date().toDateString());
    return <Badge color={over?"red":"blue"} size="sm">Due {d}{over?" (past)":""}</Badge>;
  };

  if (subView) return (
    <SubmissionsView view={subView} onBack={()=>{setSubView(null); load(classId);}} flash={flash}/>
  );

  return (
    <div className="fi">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap",marginBottom:16}}>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <span style={{fontSize:13,fontWeight:700}}>📝 Online Assignments</span>
          <Sel value={classId} onChange={setClassId} options={[{value:"",label:"Select class…"},...classes.map(c=>({value:String(c.id),label:c.name}))]} style={{width:180}}/>
        </div>
        <Btn variant="primary" onClick={()=>setModal({})} disabled={!classId}>+ New Assignment</Btn>
      </div>
      {loading ? <Card style={{textAlign:"center",color:C.textMuted,padding:"40px"}}>Loading…</Card>
      : list.length===0 ? (
        <Card style={{textAlign:"center",padding:"48px 16px"}}><div style={{fontSize:34,marginBottom:10}}>📝</div><div style={{fontSize:15,fontWeight:700,marginBottom:6}}>No assignments yet</div><div style={{fontSize:13,color:C.textMid}}>{classId?"Post the first assignment for this class.":"Pick a class to begin."}</div></Card>
      ) : (
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(320px,1fr))",gap:13}}>
          {list.map(a=>(
            <Card key={a.id}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8,marginBottom:8}}>
                <div style={{fontSize:14,fontWeight:700}}>{a.title}</div>
                <span style={{fontSize:12,fontWeight:700,color:C.accentDark,whiteSpace:"nowrap"}}>{a.max_marks} mk</span>
              </div>
              <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:9}}>
                {a.subject_name && <Badge color="purple" size="sm">{a.subject_name}</Badge>}
                {dueBadge(a.due_date)}
              </div>
              {a.instructions && <div style={{fontSize:12,color:C.textMid,marginBottom:10,maxHeight:48,overflow:"hidden"}}>{a.instructions}</div>}
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:6}}>
                <div style={{fontSize:11,color:C.textMuted}}>📥 {a.submitted||0}/{a.class_size||0} submitted · {a.graded||0} graded</div>
              </div>
              <div style={{display:"flex",gap:7,justifyContent:"flex-end",marginTop:10}}>
                <Btn size="sm" variant="secondary" onClick={()=>openSubs(a)}>Submissions</Btn>
                <Btn size="sm" variant="ghost" onClick={()=>setModal(a)}>✏️</Btn>
                <Btn size="sm" variant="ghost" onClick={()=>remove(a)}>🗑</Btn>
              </div>
            </Card>
          ))}
        </div>
      )}
      {modal && <AssignmentModal assignment={modal} classId={classId} termId={termId} subjects={subjects}
                   onClose={()=>setModal(null)} onDone={()=>{setModal(null); load(classId);}} flash={flash}/>}
      {toast && <div style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600}}>{toast}</div>}
    </div>
  );
};

const AssignmentModal = ({ assignment, classId, termId, subjects, onClose, onDone, flash }) => {
  const isEdit = !!assignment.id;
  const [f, setF] = useState({
    title: assignment.title||"", subject_id: assignment.subject_id?String(assignment.subject_id):"",
    instructions: assignment.instructions||"", resource_url: assignment.resource_url||"",
    due_date: (assignment.due_date||"").slice(0,10), max_marks: assignment.max_marks!=null?String(assignment.max_marks):"100",
  });
  const [saving, setSaving] = useState(false);
  const set = k => v => setF(p => ({ ...p, [k]: v }));
  const submit = async () => {
    if (!f.title.trim()) { flash("Title is required."); return; }
    setSaving(true);
    const payload = { ...f, class_id:Number(classId), term_id:termId, subject_id:f.subject_id?Number(f.subject_id):null, max_marks:Number(f.max_marks||100) };
    try { if (isEdit) await updateAssignment(assignment.id, payload); else await createAssignment(payload); flash("Assignment saved."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not save."); setSaving(false); }
  };
  return (
    <Modal title={isEdit?"Edit Assignment":"New Assignment"} onClose={saving?()=>{}:onClose} width={560}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
        <Input label="Title" value={f.title} onChange={set("title")} placeholder="e.g. Essay: My Hero" style={{gridColumn:"1 / -1"}}/>
        <Sel label="Subject (optional)" value={f.subject_id} onChange={set("subject_id")} options={[{value:"",label:"None"},...subjects.map(s=>({value:String(s.id),label:s.name}))]}/>
        <Input label="Due Date" value={f.due_date} onChange={set("due_date")} type="date"/>
        <Input label="Max Marks" value={f.max_marks} onChange={set("max_marks")} type="number"/>
        <Input label="Resource Link (optional)" value={f.resource_url} onChange={set("resource_url")} placeholder="https://…"/>
        <Input label="Instructions" value={f.instructions} onChange={set("instructions")} placeholder="What students should do…" style={{gridColumn:"1 / -1"}}/>
      </div>
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:18}}>
        <Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn>
        <Btn variant="primary" onClick={submit} disabled={saving||!f.title.trim()}>{saving?"Saving…":(isEdit?"Save":"Post Assignment")}</Btn>
      </div>
    </Modal>
  );
};

const SubmissionsView = ({ view, onBack, flash }) => {
  const a = view.assignment || {};
  const [rows, setRows] = useState(view.submissions || []);
  const [marks, setMarks] = useState(() => { const m={}; (view.submissions||[]).forEach(s=>{ if(s.submission_id) m[s.submission_id]={marks:s.marks??"",feedback:s.feedback||""}; }); return m; });
  const [savingId, setSavingId] = useState(null);
  const saveGrade = async (s) => {
    const g = marks[s.submission_id] || {};
    setSavingId(s.submission_id);
    try { await gradeAssignment(s.submission_id, { marks:g.marks===""?null:Number(g.marks), feedback:g.feedback||"" });
      setRows(rs=>rs.map(r=>r.submission_id===s.submission_id?{...r,marks:g.marks===""?null:Number(g.marks),feedback:g.feedback}:r)); flash("Grade saved."); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not save grade."); }
    finally { setSavingId(null); }
  };
  const submitted = rows.filter(r=>r.submission_id);
  return (
    <div className="fi">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,marginBottom:14,flexWrap:"wrap"}}>
        <Btn variant="secondary" size="sm" onClick={onBack}>← Back to assignments</Btn>
        <div style={{textAlign:"right"}}><div style={{fontSize:14,fontWeight:700}}>{a.title}</div><div style={{fontSize:12,color:C.textMid}}>{submitted.length}/{rows.length} submitted · max {a.max_marks} marks</div></div>
      </div>
      <Card style={{padding:0,overflowX:"auto"}}>
        <table style={{width:"100%",borderCollapse:"collapse"}}>
          <thead><tr style={{background:"#F8FAFC"}}>{["Student","Submitted","Answer / Link","Marks","Feedback",""].map(h=><th key={h} style={{padding:"10px 13px",textAlign:"left",fontSize:10,fontWeight:700,color:C.textMuted,textTransform:"uppercase"}}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map(s=>(
              <tr key={s.student_id} style={{borderBottom:`1px solid ${C.border}`}}>
                <td style={{padding:"10px 13px",fontSize:12,fontWeight:600}}>{s.first_name} {s.last_name}<div style={{fontSize:10,color:C.textMuted,fontFamily:"monospace"}}>{s.admission_no}</div></td>
                <td style={{padding:"10px 13px",fontSize:11,color:C.textMuted}}>{s.submitted_at?new Date(s.submitted_at).toLocaleDateString():<Badge color="gray" size="sm">Not submitted</Badge>}</td>
                <td style={{padding:"10px 13px",fontSize:12,maxWidth:260}}>
                  {s.content && <div style={{whiteSpace:"pre-wrap",maxHeight:70,overflow:"auto"}}>{s.content}</div>}
                  {s.link_url && <a href={s.link_url} target="_blank" rel="noreferrer" style={{color:C.accentDark,fontSize:11}}>🔗 link</a>}
                  {!s.content && !s.link_url && "—"}
                </td>
                <td style={{padding:"10px 13px"}}>
                  {s.submission_id ? <input type="number" min={0} max={a.max_marks} value={(marks[s.submission_id]||{}).marks ?? ""} onChange={e=>setMarks(p=>({...p,[s.submission_id]:{...(p[s.submission_id]||{}),marks:e.target.value}}))} style={{width:60,padding:"6px 8px",borderRadius:7,border:`1px solid ${C.border}`,fontSize:13,textAlign:"center",color:C.text}}/> : <span style={{color:C.textMuted}}>—</span>}
                </td>
                <td style={{padding:"10px 13px"}}>
                  {s.submission_id ? <input value={(marks[s.submission_id]||{}).feedback ?? ""} onChange={e=>setMarks(p=>({...p,[s.submission_id]:{...(p[s.submission_id]||{}),feedback:e.target.value}}))} placeholder="Feedback…" style={{width:150,padding:"6px 8px",borderRadius:7,border:`1px solid ${C.border}`,fontSize:12,color:C.text}}/> : null}
                </td>
                <td style={{padding:"10px 13px"}}>
                  {s.submission_id ? <Btn size="sm" variant="primary" onClick={()=>saveGrade(s)} disabled={savingId===s.submission_id}>{savingId===s.submission_id?"…":"Save"}</Btn> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// 10. COMMUNICATION EXTRAS — SMS Notifications, Event Reminders, Parent Portal Preview
// ═══════════════════════════════════════════════════════════════════════════════
const AUD_LABELS = { all_guardians:"All Guardians", class_guardians:"Guardians of a Class", all_staff:"All Staff" };

const Communications = () => {
  const [tab, setTab]         = useState("broadcast");
  const [aud, setAud]         = useState(null);      // {all_guardians, all_staff, classes, whatsapp_configured}
  const [history, setHistory] = useState([]);
  const [events, setEvents]   = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [evtModal, setEvtModal]   = useState(null);  // {} = new, event obj = edit
  const [remindFor, setRemindFor] = useState(null);  // event being reminded
  const [previewId, setPreviewId] = useState("");
  const [preview, setPreview]     = useState(null);
  const [toast, setToast]     = useState("");
  const flash = m => { setToast(m); setTimeout(() => setToast(""), 3600); };

  const [form, setForm] = useState({ audience:"all_guardians", class_id:"", subject:"", body:"", email:true, whatsapp:false });
  const setF = patch => setForm(f => ({ ...f, ...patch }));

  const waOn    = !!aud?.whatsapp_configured;
  const classes = aud?.classes || [];

  const loadAud     = () => getAudiences().then(r => setAud(r?.data || null)).catch(() => setAud(null));
  const loadHistory = () => getCommunications().then(r => setHistory(arrOf(r))).catch(() => setHistory([]));
  const loadEvents  = () => getEvents().then(r => setEvents(arrOf(r))).catch(() => setEvents([]));

  useEffect(() => {
    let dead = false;
    (async () => {
      setLoading(true);
      try {
        await Promise.all([loadAud(), loadHistory(), loadEvents()]);
        const st = await getStudents({ per_page: 200, sort: "class" }).then(r => arrOf(r, "students")).catch(() => []);
        if (!dead) setStudents(st);
      } finally { if (!dead) setLoading(false); }
    })();
    return () => { dead = true; };
  }, []);

  const audCount = (a, classId) => {
    if (a === "all_staff") return aud?.all_staff ?? 0;
    if (a === "class_guardians") { const c = classes.find(c => String(c.id) === String(classId)); return c ? Number(c.students) : 0; }
    return aud?.all_guardians ?? 0;
  };
  const channelsOf = f => [f.email && "email", f.whatsapp && "whatsapp"].filter(Boolean);

  const submit = async () => {
    const chans = channelsOf(form);
    if (!form.body.trim())  return flash("Enter a message to send.");
    if (chans.length === 0) return flash("Pick at least one channel (Email or WhatsApp).");
    if (form.audience === "class_guardians" && !form.class_id) return flash("Pick a class for this audience.");
    setSending(true);
    try {
      const r = await sendCommunication({
        subject: form.subject, body: form.body, audience: form.audience,
        class_id: form.audience === "class_guardians" ? form.class_id : "", channels: chans,
      });
      flash(r?.message || "Broadcast sent.");
      setF({ subject:"", body:"" });
      loadHistory();
    } catch (e) { flash(e?.message || e?.data?.message || "Could not send the broadcast."); }
    finally { setSending(false); }
  };

  const removeEvent = async ev => {
    if (!window.confirm(`Delete event "${ev.title}"?`)) return;
    try { await apiDeleteEvent(ev.id); flash("Event deleted."); loadEvents(); }
    catch (e) { flash(e?.message || "Could not delete event."); }
  };

  const openPreview = async sid => {
    setPreviewId(sid); setPreview(null);
    if (!sid) return;
    try { const r = await getParentPreview(sid); setPreview(r?.data || null); }
    catch (e) { flash(e?.message || "Could not load preview."); }
  };

  const chTag = ch => ch.split(",").map(c => c === "whatsapp" ? "💬" : "📧").join(" ");
  const naira = n => "₦" + Number(n || 0).toLocaleString();

  return (
    <div className="fi">
      <Tabs tabs={[{id:"broadcast",label:"📣 Broadcast"},{id:"reminders",label:"⏰ Event Reminders"},{id:"parentportal",label:"👨‍👩‍👧 Parent Preview"}]} active={tab} onChange={setTab}/>
      <div style={{marginTop:16}}>
        {loading ? <Card style={{textAlign:"center",color:C.textMuted,padding:"44px"}}>Loading communications…</Card> : <>

        {/* ── BROADCAST ──────────────────────────────────────────────────── */}
        {tab==="broadcast" && (
          <div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:11,marginBottom:16}}>
              <StatCard label="Guardians Reachable" value={aud?.all_guardians ?? 0}        color={C.sky}    icon="👨‍👩‍👧"/>
              <StatCard label="Staff Reachable"      value={aud?.all_staff ?? 0}            color={C.accent} icon="🧑‍🏫"/>
              <StatCard label="WhatsApp"             value={waOn?"Connected":"Email only"}  sub={waOn?"Twilio ready":"Add Twilio config"} color={waOn?C.teal:C.amber} icon="💬"/>
            </div>

            <div style={{display:"grid",gridTemplateColumns:"minmax(0,1.3fr) minmax(0,1fr)",gap:14,alignItems:"start"}}>
              <Card>
                <div style={{fontSize:14,fontWeight:800,marginBottom:14}}>Compose a message</div>
                <div style={{display:"grid",gridTemplateColumns:form.audience==="class_guardians"?"1fr 1fr":"1fr",gap:11,marginBottom:11}}>
                  <Sel label="Audience" value={form.audience} onChange={v=>setF({audience:v})}
                       options={Object.entries(AUD_LABELS).map(([value,label])=>({value,label}))}/>
                  {form.audience==="class_guardians" && (
                    <Sel label="Class" value={form.class_id} onChange={v=>setF({class_id:v})}
                         options={[{value:"",label:"Select class…"},...classes.map(c=>({value:String(c.id),label:`${c.name} (${c.students})`}))]}/>
                  )}
                </div>
                <div style={{marginBottom:11}}>
                  <Input label="Subject (optional)" value={form.subject} onChange={v=>setF({subject:v})} placeholder="e.g. 2nd Term Fees Reminder"/>
                </div>
                <label style={{fontSize:11,fontWeight:700,color:C.textMid,letterSpacing:".4px",textTransform:"uppercase"}}>Message</label>
                <textarea value={form.body} onChange={e=>setF({body:e.target.value})} placeholder="Type your message to parents or staff…"
                  style={{width:"100%",minHeight:120,marginTop:4,padding:"10px 12px",borderRadius:8,border:`1px solid ${C.border}`,fontSize:13,fontFamily:"inherit",outline:"none",resize:"vertical",boxSizing:"border-box"}}/>

                <div style={{display:"flex",alignItems:"center",gap:18,margin:"14px 0 4px",flexWrap:"wrap"}}>
                  <div style={{fontSize:11,fontWeight:700,color:C.textMid,letterSpacing:".4px",textTransform:"uppercase"}}>Channels</div>
                  <label style={{display:"flex",alignItems:"center",gap:7,fontSize:13,cursor:"pointer"}}>
                    <input type="checkbox" checked={form.email} onChange={e=>setF({email:e.target.checked})}/> 📧 Email
                  </label>
                  <label style={{display:"flex",alignItems:"center",gap:7,fontSize:13,cursor:waOn?"pointer":"not-allowed",opacity:waOn?1:.5}} title={waOn?"":"Add config/twilio.php on the server to enable WhatsApp"}>
                    <input type="checkbox" checked={form.whatsapp} disabled={!waOn} onChange={e=>setF({whatsapp:e.target.checked})}/> 💬 WhatsApp
                  </label>
                </div>
                {!waOn && <div style={{fontSize:11.5,color:C.textMuted,marginBottom:4}}>WhatsApp is off until Twilio is configured on the server. Email works now.</div>}

                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:14,borderTop:`1px solid ${C.border}`,paddingTop:14}}>
                  <div style={{fontSize:12.5,color:C.textMid}}>Sending to <b style={{color:C.text}}>{audCount(form.audience,form.class_id)}</b> recipient(s)</div>
                  <Btn variant="primary" onClick={submit} disabled={sending}>{sending?"Sending…":"📤 Send Broadcast"}</Btn>
                </div>
              </Card>

              <Card style={{padding:"16px 18px"}}>
                <div style={{fontSize:13,fontWeight:800,marginBottom:12}}>Recent broadcasts</div>
                {history.length===0 ? (
                  <div style={{fontSize:12.5,color:C.textMuted,padding:"20px 0",textAlign:"center"}}>No messages sent yet.</div>
                ) : (
                  <div style={{display:"flex",flexDirection:"column",gap:10,maxHeight:430,overflowY:"auto"}}>
                    {history.map(m=>(
                      <div key={m.id} style={{border:`1px solid ${C.border}`,borderRadius:10,padding:"10px 12px"}}>
                        <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center",marginBottom:4}}>
                          <div style={{fontSize:12.5,fontWeight:700,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{m.subject||"(no subject)"}</div>
                          <Badge color={m.kind==="reminder"?"amber":"blue"} size="sm">{m.kind}</Badge>
                        </div>
                        <div style={{fontSize:11.5,color:C.textMid,marginBottom:6,display:"-webkit-box",WebkitLineClamp:2,WebkitBoxOrient:"vertical",overflow:"hidden"}}>{m.body}</div>
                        <div style={{display:"flex",gap:10,flexWrap:"wrap",fontSize:11,color:C.textMuted}}>
                          <span>{chTag(m.channels)}</span>
                          <span>{AUD_LABELS[m.audience]||m.audience}{m.class_name?` · ${m.class_name}`:""}</span>
                          <span style={{color:C.accentDark}}>✓ {Number(m.sent_email)+Number(m.sent_whatsapp)} sent</span>
                          {Number(m.failed)>0 && <span style={{color:C.coral}}>✗ {m.failed} failed</span>}
                          {Number(m.skipped)>0 && <span>– {m.skipped} skipped</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}

        {/* ── EVENT REMINDERS ────────────────────────────────────────────── */}
        {tab==="reminders" && (
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
              <div style={{fontSize:13,color:C.textMid}}>Create events, then send a reminder to the right audience over email or WhatsApp.</div>
              <Btn variant="primary" onClick={()=>setEvtModal({})}>+ Add Event</Btn>
            </div>
            {events.length===0 ? (
              <Card style={{textAlign:"center",padding:"48px 16px"}}><div style={{fontSize:34,marginBottom:10}}>⏰</div><div style={{fontSize:15,fontWeight:700,marginBottom:6}}>No events yet</div><div style={{fontSize:13,color:C.textMid}}>Add an event to schedule reminders.</div></Card>
            ) : (
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))",gap:13}}>
                {events.map(ev=>{
                  const past = new Date(ev.event_date) < new Date(new Date().toDateString());
                  return (
                  <Card key={ev.id}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
                      <div>
                        <div style={{fontSize:14,fontWeight:700}}>{ev.title}</div>
                        <div style={{fontSize:11.5,color:C.textMuted,marginTop:2}}>📅 {new Date(ev.event_date).toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",year:"numeric"})}</div>
                      </div>
                      <Badge color={past?"gray":"green"} size="sm">{past?"Past":"Upcoming"}</Badge>
                    </div>
                    {ev.description && <div style={{fontSize:12.5,color:C.textMid,marginBottom:10,display:"-webkit-box",WebkitLineClamp:3,WebkitBoxOrient:"vertical",overflow:"hidden"}}>{ev.description}</div>}
                    <div style={{fontSize:11.5,color:C.textMuted,marginBottom:10}}>👥 {AUD_LABELS[ev.audience]||ev.audience}{ev.class_name?` · ${ev.class_name}`:""}</div>
                    {ev.reminder_sent_at && <div style={{fontSize:11,color:C.accentDark,marginBottom:10}}>✓ Reminder sent {new Date(ev.reminder_sent_at).toLocaleDateString("en-GB")}</div>}
                    <div style={{display:"flex",gap:8,borderTop:`1px solid ${C.border}`,paddingTop:11}}>
                      <Btn size="sm" variant="primary" onClick={()=>setRemindFor(ev)}>📤 Send Reminder</Btn>
                      <Btn size="sm" variant="secondary" onClick={()=>setEvtModal(ev)}>Edit</Btn>
                      <Btn size="sm" variant="ghost" onClick={()=>removeEvent(ev)}>Delete</Btn>
                    </div>
                  </Card>
                );})}
              </div>
            )}
          </div>
        )}

        {/* ── PARENT PORTAL PREVIEW ──────────────────────────────────────── */}
        {tab==="parentportal" && (
          <div>
            <Card style={{marginBottom:14}}>
              <div style={{display:"flex",gap:12,alignItems:"flex-end",flexWrap:"wrap"}}>
                <Sel label="Preview a student's parent view" value={previewId} onChange={openPreview} style={{minWidth:280}}
                     options={[{value:"",label:"Select a student…"},...students.map(s=>({value:String(s.id),label:`${[s.first_name,s.last_name].filter(Boolean).join(" ")} — ${s.class_name||s.student_id}`}))]}/>
                <div style={{fontSize:12,color:C.textMuted,paddingBottom:8}}>A read-only snapshot of what a parent sees for their child.</div>
              </div>
            </Card>
            {!previewId ? (
              <Card style={{textAlign:"center",padding:"48px 16px"}}><div style={{fontSize:34,marginBottom:10}}>👨‍👩‍👧</div><div style={{fontSize:15,fontWeight:700,marginBottom:6}}>Select a student above</div><div style={{fontSize:13,color:C.textMid}}>See their guardian, attendance, results and fee summary.</div></Card>
            ) : !preview ? (
              <Card style={{textAlign:"center",color:C.textMuted,padding:"40px"}}>Loading preview…</Card>
            ) : (
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))",gap:13}}>
                <Card>
                  <div style={{fontSize:11,fontWeight:700,color:C.textMuted,textTransform:"uppercase",letterSpacing:".4px",marginBottom:10}}>Student</div>
                  <div style={{display:"flex",gap:11,alignItems:"center",marginBottom:12}}>
                    <Avatar initials={(preview.student.name||"?").split(" ").map(x=>x[0]).slice(0,2).join("")} size={46}/>
                    <div><div style={{fontSize:14,fontWeight:700}}>{preview.student.name}</div><div style={{fontSize:11.5,color:C.textMuted}}>{preview.student.class_name} · {preview.student.student_id}</div></div>
                  </div>
                  <div style={{fontSize:12.5,color:C.textMid,lineHeight:1.9}}>
                    <div><b style={{color:C.text}}>Guardian:</b> {preview.student.guardian_name||"—"}</div>
                    <div><b style={{color:C.text}}>Email:</b> {preview.student.guardian_email||"—"}</div>
                    <div><b style={{color:C.text}}>Phone:</b> {preview.student.guardian_phone||"—"}</div>
                  </div>
                </Card>
                <Card>
                  <div style={{fontSize:11,fontWeight:700,color:C.textMuted,textTransform:"uppercase",letterSpacing:".4px",marginBottom:10}}>Attendance {preview.term?.name?`· ${preview.term.name}`:""}</div>
                  <div style={{fontSize:30,fontWeight:800,color:C.sky}}>{preview.attendance.rate!=null?`${preview.attendance.rate}%`:"—"}</div>
                  <div style={{fontSize:12.5,color:C.textMid,marginTop:4}}>Present {preview.attendance.present} of {preview.attendance.total} recorded days</div>
                </Card>
                <Card>
                  <div style={{fontSize:11,fontWeight:700,color:C.textMuted,textTransform:"uppercase",letterSpacing:".4px",marginBottom:10}}>Fees</div>
                  <div style={{fontSize:12.5,color:C.textMid,lineHeight:2}}>
                    <div style={{display:"flex",justifyContent:"space-between"}}><span>Invoiced</span><b style={{color:C.text}}>{naira(preview.fees.invoiced)}</b></div>
                    <div style={{display:"flex",justifyContent:"space-between"}}><span>Paid</span><b style={{color:C.accentDark}}>{naira(preview.fees.paid)}</b></div>
                    <div style={{display:"flex",justifyContent:"space-between",borderTop:`1px solid ${C.border}`,paddingTop:6,marginTop:4}}><span>Balance</span><b style={{color:Number(preview.fees.balance)>0?C.coral:C.text}}>{naira(preview.fees.balance)}</b></div>
                  </div>
                </Card>
                <Card style={{gridColumn:"1 / -1"}}>
                  <div style={{fontSize:11,fontWeight:700,color:C.textMuted,textTransform:"uppercase",letterSpacing:".4px",marginBottom:10}}>Results {preview.term?.name?`· ${preview.term.name}`:""}</div>
                  {preview.subjects.length===0 ? <div style={{fontSize:12.5,color:C.textMuted}}>No scores recorded for this term yet.</div> : (
                    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",gap:8}}>
                      {preview.subjects.map((s,i)=>(
                        <div key={i} style={{display:"flex",justifyContent:"space-between",border:`1px solid ${C.border}`,borderRadius:8,padding:"7px 11px",fontSize:12.5}}>
                          <span style={{color:C.textMid,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{s.subject}</span><b>{Math.round(Number(s.total))}</b>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            )}
          </div>
        )}
        </>}
      </div>

      {evtModal && <EventModal event={evtModal} classes={classes} waOn={waOn}
        onClose={()=>setEvtModal(null)} onDone={()=>{setEvtModal(null); loadEvents();}} flash={flash}/>}
      {remindFor && <ReminderModal event={remindFor} waOn={waOn}
        onClose={()=>setRemindFor(null)} onDone={()=>{setRemindFor(null); loadEvents(); loadHistory();}} flash={flash}/>}
      {toast && <div style={{position:"fixed",bottom:26,right:26,zIndex:2000,background:C.navy,color:"#fff",padding:"11px 18px",borderRadius:11,fontSize:12,fontWeight:600,maxWidth:360}}>{toast}</div>}
    </div>
  );
};

// Create / edit a school event.
const EventModal = ({ event, classes, onClose, onDone, flash }) => {
  const isEdit = !!event.id;
  const [f, setF] = useState({
    title: event.title || "", description: event.description || "",
    event_date: event.event_date ? String(event.event_date).slice(0,10) : "",
    audience: event.audience || "all_guardians", class_id: event.class_id ? String(event.class_id) : "",
  });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!f.title.trim() || !f.event_date) return flash("Event title and date are required.");
    if (f.audience==="class_guardians" && !f.class_id) return flash("Pick a class for this audience.");
    setSaving(true);
    try {
      const payload = { ...f, class_id: f.audience==="class_guardians" ? f.class_id : "" };
      if (isEdit) await updateEvent(event.id, payload); else await apiSaveEvent(payload);
      flash(isEdit?"Event updated.":"Event created."); onDone();
    } catch (e) { flash(e?.message || e?.data?.message || "Could not save event."); setSaving(false); }
  };
  return (
    <Modal title={isEdit?"Edit Event":"Add Event"} onClose={onClose} width={520}>
      <div style={{display:"flex",flexDirection:"column",gap:12}}>
        <Input label="Event title" value={f.title} onChange={v=>setF(s=>({...s,title:v}))} placeholder="e.g. End of Term Exams"/>
        <div style={{display:"grid",gridTemplateColumns:f.audience==="class_guardians"?"1fr 1fr":"1fr",gap:11}}>
          <Input label="Date" type="date" value={f.event_date} onChange={v=>setF(s=>({...s,event_date:v}))}/>
          {f.audience==="class_guardians" && (
            <Sel label="Class" value={f.class_id} onChange={v=>setF(s=>({...s,class_id:v}))}
                 options={[{value:"",label:"Select class…"},...classes.map(c=>({value:String(c.id),label:c.name}))]}/>
          )}
        </div>
        <Sel label="Reminder audience" value={f.audience} onChange={v=>setF(s=>({...s,audience:v}))}
             options={Object.entries(AUD_LABELS).map(([value,label])=>({value,label}))}/>
        <div>
          <label style={{fontSize:11,fontWeight:700,color:C.textMid,letterSpacing:".4px",textTransform:"uppercase"}}>Description (optional)</label>
          <textarea value={f.description} onChange={e=>setF(s=>({...s,description:e.target.value}))} placeholder="Details included in the reminder message…"
            style={{width:"100%",minHeight:84,marginTop:4,padding:"10px 12px",borderRadius:8,border:`1px solid ${C.border}`,fontSize:13,fontFamily:"inherit",outline:"none",resize:"vertical",boxSizing:"border-box"}}/>
        </div>
        <div style={{display:"flex",justifyContent:"flex-end",gap:9,marginTop:4}}>
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" onClick={save} disabled={saving}>{saving?"Saving…":isEdit?"Save Changes":"Create Event"}</Btn>
        </div>
      </div>
    </Modal>
  );
};

// Pick channels and send a reminder for an event.
const ReminderModal = ({ event, waOn, onClose, onDone, flash }) => {
  const [email, setEmail] = useState(true);
  const [whatsapp, setWhatsapp] = useState(false);
  const [sending, setSending] = useState(false);
  const send = async () => {
    const chans = [email && "email", whatsapp && "whatsapp"].filter(Boolean);
    if (chans.length===0) return flash("Pick at least one channel.");
    setSending(true);
    try { const r = await sendEventReminder(event.id, { channels: chans }); flash(r?.message || "Reminder sent."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not send reminder."); setSending(false); }
  };
  return (
    <Modal title={`Send reminder: ${event.title}`} onClose={onClose} width={460}>
      <div style={{fontSize:13,color:C.textMid,marginBottom:14}}>
        A reminder for <b style={{color:C.text}}>{event.title}</b> ({new Date(event.event_date).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}) will be sent to <b style={{color:C.text}}>{AUD_LABELS[event.audience]||event.audience}</b>{event.class_name?` · ${event.class_name}`:""}.
      </div>
      <div style={{display:"flex",gap:18,marginBottom:16,flexWrap:"wrap"}}>
        <label style={{display:"flex",alignItems:"center",gap:7,fontSize:13,cursor:"pointer"}}><input type="checkbox" checked={email} onChange={e=>setEmail(e.target.checked)}/> 📧 Email</label>
        <label style={{display:"flex",alignItems:"center",gap:7,fontSize:13,cursor:waOn?"pointer":"not-allowed",opacity:waOn?1:.5}} title={waOn?"":"Twilio not configured"}><input type="checkbox" checked={whatsapp} disabled={!waOn} onChange={e=>setWhatsapp(e.target.checked)}/> 💬 WhatsApp</label>
      </div>
      <div style={{display:"flex",justifyContent:"flex-end",gap:9}}>
        <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
        <Btn variant="primary" onClick={send} disabled={sending}>{sending?"Sending…":"📤 Send Reminder"}</Btn>
      </div>
    </Modal>
  );
};


// ═══════════════════════════════════════════════════════════════════════════════
// 11. REPORTS & ANALYTICS (enhanced)
// ═══════════════════════════════════════════════════════════════════════════════
const Analytics = () => {
  const [tab, setTab]     = useState("performance");
  const [terms, setTerms] = useState([]);
  const [termId, setTermId] = useState(null);
  const [perf, setPerf]   = useState(null);
  const [att, setAtt]     = useState(null);
  const [fin, setFin]     = useState(null);
  const [adm, setAdm]     = useState(null);
  const [loading, setLoading] = useState(false);
  const money = n => { n = Number(n||0); return n>=1e6 ? "₦"+(n/1e6).toFixed(1)+"M" : n>=1e3 ? "₦"+(n/1e3).toFixed(0)+"k" : "₦"+n.toLocaleString(); };
  const unwrap = r => r?.data ?? r;

  useEffect(() => {
    getTerms().then(r => { const ts = arrOf(r); setTerms(ts); const cur = ts.find(t=>t.is_current)||ts[0]; setTermId(cur?.id ?? null); }).catch(()=>{});
  }, []);

  useEffect(() => {
    if (termId===null && tab!=="admissions") return;
    setLoading(true);
    const done = () => setLoading(false);
    if (tab==="performance") getPerfAnalytics(termId).then(r=>setPerf(unwrap(r))).catch(()=>setPerf(null)).finally(done);
    else if (tab==="attendance") getAttAnalytics(termId).then(r=>setAtt(unwrap(r))).catch(()=>setAtt(null)).finally(done);
    else if (tab==="finance") getFinanceAnalytics(termId).then(r=>setFin(unwrap(r))).catch(()=>setFin(null)).finally(done);
    else if (tab==="admissions") getAdmissionAnalytics().then(r=>setAdm(unwrap(r))).catch(()=>setAdm(null)).finally(done);
  }, [tab, termId]);

  const BarChart = ({ data, color = C.accent, height = 120, fmt }) => {
    const rows = (data||[]).filter(d => d && d.value!=null);
    if (!rows.length) return <div style={{fontSize:12,color:C.textMuted,padding:"24px 0",textAlign:"center"}}>No data yet.</div>;
    const max = Math.max(...rows.map(d => Number(d.value))) || 1;
    return (
      <div style={{ display:"flex", alignItems:"flex-end", gap:8, height }}>
        {rows.map((d, i) => (
          <div key={i} style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:4, minWidth:0 }}>
            <div style={{ fontSize:10, fontWeight:600, color:C.textMid }}>{fmt?fmt(d.value):d.value}{d.unit||""}</div>
            <div style={{ width:"100%", background:color, borderRadius:"4px 4px 0 0", height:Math.max(2,Math.round((Number(d.value)/max)*(height-24))) }}/>
            <div style={{ fontSize:9, color:C.textMuted, textAlign:"center", lineHeight:1.2, overflow:"hidden", textOverflow:"ellipsis", maxWidth:"100%", whiteSpace:"nowrap" }}>{d.label}</div>
          </div>
        ))}
      </div>
    );
  };

  const Bars = ({ rows, max, fmt, colorFor }) => {
    if (!rows || !rows.length) return <div style={{fontSize:12,color:C.textMuted,padding:"16px 0"}}>No data yet.</div>;
    const m = max || Math.max(1, ...rows.map(r=>Number(r.value)||0));
    return rows.map((r,i)=>{const pct=Math.round((Number(r.value)||0)/m*100);const col=colorFor?colorFor(Number(r.value)):C.accent;return(
      <div key={i} style={{marginBottom:9}}>
        <div style={{display:"flex",justifyContent:"space-between",fontSize:12,marginBottom:3}}><span style={{fontWeight:600,textTransform:"capitalize"}}>{r.label}</span><span style={{color:C.textMid}}>{fmt?fmt(r.value):r.value}</span></div>
        <div style={{height:6,borderRadius:99,background:C.border}}><div style={{height:6,borderRadius:99,background:col,width:pct+"%"}}/></div>
      </div>
    );});
  };

  const findVal = (arr, label) => (arr||[]).find(s=>s.label===label)?.value ?? 0;

  return (
    <div className="fi">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
        <Tabs tabs={[{id:"performance",label:"📊 Student Performance"},{id:"attendance",label:"✅ Attendance Analytics"},{id:"finance",label:"💰 Financial Reports"},{id:"admissions",label:"🎓 Admission Stats"}]} active={tab} onChange={setTab}/>
        {tab!=="admissions" && terms.length>0 && (
          <Sel value={termId?String(termId):""} onChange={v=>setTermId(Number(v))} options={terms.map(t=>({value:String(t.id),label:t.name+(t.is_current?" (current)":"")}))} style={{width:190}}/>
        )}
      </div>
      <div style={{ marginTop:16 }}>
        {loading && <Card style={{textAlign:"center",color:C.textMuted,padding:"20px"}}>Loading…</Card>}

        {tab==="performance" && perf && (
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))", gap:12 }}>
              <StatCard label="School Average" value={perf.summary?.school_average!=null?perf.summary.school_average+"%":"—"} color={C.accent} icon="📊"/>
              <StatCard label="Top Overall" value={perf.summary?.top!=null?perf.summary.top+"%":"—"} color={C.sky} icon="🏆"/>
              <StatCard label="At Risk (<50%)" value={perf.summary?.at_risk ?? 0} color={C.coral} icon="⚠️"/>
              <StatCard label="Distinction (≥80%)" value={perf.summary?.distinction ?? 0} color={C.accentDark} icon="⭐"/>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(300px,1fr))", gap:14 }}>
              <Card><div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>Average by Subject</div><BarChart data={perf.by_subject} color={C.accent}/></Card>
              <Card><div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>Average by Class</div><BarChart data={perf.by_class} color={C.sky}/></Card>
            </div>
            <Card>
              <div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>📋 Class Performance Rankings</div>
              {(!perf.rankings||!perf.rankings.length) ? <div style={{fontSize:12,color:C.textMuted}}>No grades entered for this term yet.</div> : (
              <table style={{ width:"100%", borderCollapse:"collapse" }}>
                <thead><tr style={{ background:"#F8FAFC" }}>{["Rank","Class","Avg Score","Passed","Failed"].map(h=><th key={h} style={{ padding:"10px 13px", textAlign:"left", fontSize:10, fontWeight:700, color:C.textMuted, textTransform:"uppercase" }}>{h}</th>)}</tr></thead>
                <tbody>
                  {perf.rankings.map((r,i)=>(
                    <tr key={i} style={{ borderBottom:`1px solid ${C.border}` }}>
                      <td style={{ padding:"10px 13px" }}><div style={{ width:26, height:26, borderRadius:"50%", background:i<3?[C.amber,C.borderDark,C.orange][i]+"22":"#F3F4F6", display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:700 }}>{i+1}</div></td>
                      <td style={{ padding:"10px 13px", fontSize:13, fontWeight:700 }}>{r.class_name}</td>
                      <td style={{ padding:"10px 13px", fontSize:13, fontWeight:700, color:C.accentDark }}>{r.avg!=null?r.avg+"%":"—"}</td>
                      <td style={{ padding:"10px 13px", fontSize:12, color:C.accentDark, fontWeight:600 }}>{r.passed}</td>
                      <td style={{ padding:"10px 13px", fontSize:12, color:C.coral, fontWeight:600 }}>{r.failed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              )}
            </Card>
          </div>
        )}

        {tab==="attendance" && att && (
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))", gap:12 }}>
              <StatCard label="Overall Rate" value={att.overall_rate!=null?att.overall_rate+"%":"—"} color={C.accent} icon="✅"/>
              <StatCard label="Records" value={(att.records||0).toLocaleString()} color={C.sky} icon="🗓"/>
              <StatCard label="Present Marks" value={(att.present||0).toLocaleString()} color={C.purple} icon="👥"/>
              <StatCard label="Chronic Absent (>5)" value={att.chronic_absent ?? 0} color={C.coral} icon="🔴"/>
            </div>
            <Card>
              <div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>Attendance Rate by Class</div>
              <Bars rows={att.by_class} max={100} fmt={v=>v+"%"} colorFor={v=>v>=95?C.accent:v>=85?C.amber:C.coral}/>
            </Card>
          </div>
        )}

        {tab==="finance" && fin && (
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))", gap:12 }}>
              <StatCard label="Collected" value={money(fin.collected)} color={C.accent} icon="💰"/>
              <StatCard label="Outstanding" value={money(fin.outstanding)} color={C.coral} icon="⏳"/>
              <StatCard label="Expenses" value={money(fin.expenses)} color={C.amber} icon="💸"/>
              <StatCard label="Net" value={money(fin.net)} color={C.accentDark} icon="📈"/>
              <StatCard label="Collection Rate" value={fin.collection_rate!=null?fin.collection_rate+"%":"—"} color={C.sky} icon="✅"/>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(300px,1fr))", gap:14 }}>
              <Card><div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>Collection by Term</div><BarChart data={fin.by_term} color={C.accent} fmt={money}/></Card>
              <Card><div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>Expense Breakdown</div><Bars rows={fin.by_category} fmt={money}/></Card>
            </div>
          </div>
        )}

        {tab==="admissions" && adm && (
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))", gap:12 }}>
              <StatCard label="Applications" value={adm.total ?? 0} color={C.sky} icon="📋"/>
              <StatCard label="Approved" value={findVal(adm.by_status,"approved")} color={C.accent} icon="✅"/>
              <StatCard label="Pending" value={findVal(adm.by_status,"pending")} color={C.amber} icon="⏳"/>
              <StatCard label="Enrolled Students" value={adm.enrolled ?? 0} color={C.purple} icon="🎓"/>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(300px,1fr))", gap:14 }}>
              <Card><div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>Applications by Class</div><BarChart data={adm.by_class} color={C.purple}/></Card>
              <Card><div style={{ fontSize:13, fontWeight:700, marginBottom:14 }}>By Status</div><Bars rows={adm.by_status} colorFor={()=>C.sky}/></Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// MODULE NAVIGATOR — demo shell to preview all new modules
// ═══════════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════════
// LOGIN
// ═══════════════════════════════════════════════════════════════════════════════
const Login = ({ onSuccess }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [school, setSchool] = useState(null);   // public branding for the footer

  useEffect(() => { getPublicSchoolInfo().then(setSchool).catch(() => {}); }, []);

  const submit = async (e) => {
    if (e) e.preventDefault();
    if (!email || !password) { setError("Email/Student ID and password are required."); return; }
    setSubmitting(true);
    setError(null);
    try {
      await apiLogin(email, password);
      onSuccess();
    } catch (err) {
      setError(err?.message || "Login failed. Check your credentials and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{minHeight:"100vh",background:`linear-gradient(135deg, ${C.navy} 0%, ${C.navyMid} 100%)`,display:"flex",alignItems:"center",justifyContent:"center",padding:20,fontFamily:"Sora,sans-serif"}}>
      <style>{G}</style>
      <form onSubmit={submit} className="su" style={{background:C.surface,borderRadius:16,padding:"36px 32px",width:"100%",maxWidth:400,boxShadow:"0 24px 60px rgba(0,0,0,.25)"}}>
        <div style={{display:"flex",alignItems:"center",gap:11,marginBottom:6}}>
          <div style={{width:38,height:38,borderRadius:10,background:C.accent,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20}}>⚡</div>
          <span style={{fontSize:18,fontWeight:700,letterSpacing:"-.3px"}}>LearnersForge</span>
        </div>
        <div style={{fontSize:13,color:C.textMid,marginBottom:24}}>Sign in to continue to your school dashboard.</div>

        <div style={{display:"flex",flexDirection:"column",gap:14}}>
          <Input label="Email or Student ID" value={email} onChange={setEmail} placeholder="you@school.edu  or  ST0001" type="text"/>
          <Input label="Password" value={password} onChange={setPassword} placeholder="••••••••" type="password"/>
        </div>

        {error && (
          <div style={{marginTop:14,padding:"9px 12px",borderRadius:8,background:C.coralLight,color:"#991B1B",fontSize:12,fontWeight:500}}>{error}</div>
        )}

        <Btn type="submit" variant="primary" size="lg" disabled={submitting} style={{width:"100%",marginTop:18,justifyContent:"center"}}>
          {submitting ? (
            <>
              <span style={{width:14,height:14,borderRadius:"50%",border:"2px solid rgba(255,255,255,.4)",borderTopColor:"#fff",animation:"spin .8s linear infinite",display:"inline-block"}}/>
              Signing in…
            </>
          ) : "Sign In"}
        </Btn>

        <div style={{marginTop:16,textAlign:"center",fontSize:11,color:C.textMuted}}>
          {(school?.name || "LearnersForge")}{school?.session ? ` · ${school.session} Session` : ""}
        </div>
      </form>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// STUDENT PORTAL  — exam taking with saved, auto-scored submissions
// ═══════════════════════════════════════════════════════════════════════════════
const StudentPortal = ({ user, school, onLogout }) => {
  const [tab,        setTab]        = useState("exams");   // exams | results | assignments
  const [view,       setView]       = useState("list");    // list | take
  const [exams,      setExams]      = useState([]);
  const [results,    setResults]    = useState([]);
  const [assignments,setAssignments]= useState([]);
  const [submitAsg,  setSubmitAsg]  = useState(null);      // assignment being submitted
  const [reviewing,  setReviewing]  = useState(null);      // { submission, questions } corrections view
  const [reviewBusy, setReviewBusy] = useState(false);
  const [loading,    setLoading]    = useState(true);
  const [active,     setActive]     = useState(null);      // exam being taken (with questions)
  const [answers,    setAnswers]    = useState({});
  const [current,    setCurrent]    = useState(0);
  const [timeLeft,   setTimeLeft]   = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result,     setResult]     = useState(null);      // submission outcome
  const [toast,      setToast]      = useState("");
  const flash = m => { setToast(m); setTimeout(() => setToast(""), 3000); };
  const optsOf = o => Array.isArray(o) ? o : (typeof o === "string" ? (parseJsonLoose(o) || []) : []);
  const fmt = s => `${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`;

  const loadExams   = () => { setLoading(true); getMyExams().then(r => setExams(arrOf(r))).catch(() => setExams([])).finally(() => setLoading(false)); };
  const loadResults = () => getMyResults().then(r => setResults(arrOf(r))).catch(() => setResults([]));
  const loadAssignments = () => getMyOnlineAssignments().then(r => setAssignments(arrOf(r))).catch(() => setAssignments([]));
  useEffect(() => { loadExams(); loadResults(); loadAssignments(); }, []);

  const openReview = async (subId) => {
    setReviewBusy(true);
    try {
      const r = await getMyResultDetail(subId);
      setReviewing(r?.data ?? r);
    } catch (e) { flash(e?.message || e?.data?.message || "Corrections aren't available yet."); }
    finally { setReviewBusy(false); }
  };

  // Format a stored answer (student's or correct) for display.
  const fmtAns = (q, val) => {
    if (val === null || val === undefined || val === "") return "—";
    const opts = optsOf(q.options);
    if (q.type === "mcq") return (!isNaN(val) && opts.length) ? (opts[Number(val)] ?? val) : val;
    if (q.type === "tf")  return (val === 0 || val === "0" || /^(1|true|t|yes)$/i.test(String(val))) ? "True"
                               : (val === 1 || val === "1" || /^(0|false|f|no)$/i.test(String(val))) ? "False" : String(val);
    return String(val);
  };

  const doSubmit = useCallback(async (auto = false) => {
    if (!active || submitting) return;
    setSubmitting(true);
    const used = (Number(active.duration)||60)*60 - timeLeft;
    try {
      const res = await submitMyExam(active.id, answers, Math.max(0, used));
      setResult(res?.data ?? res);
      loadExams(); loadResults();
    } catch (e) {
      const msg = e?.message || e?.data?.message || "Submission failed.";
      flash(msg);
      if (e?.status === 409 || /already/i.test(msg)) { setView("list"); setActive(null); }
    } finally { setSubmitting(false); }
  }, [active, answers, timeLeft, submitting]);

  // Countdown while taking; auto-submit at zero.
  useEffect(() => {
    if (view !== "take" || result || !active) return;
    if (timeLeft <= 0) { doSubmit(true); return; }
    const t = setInterval(() => setTimeLeft(p => Math.max(0, p-1)), 1000);
    return () => clearInterval(t);
  }, [view, result, active, timeLeft, doSubmit]);

  const startExam = async (id) => {
    try {
      const r = await getMyExam(id);
      const d = r?.data ?? r;
      const qs = (d?.questions || []).map(q => ({ ...q, options: optsOf(q.options) }));
      if (!qs.length) { flash("This exam has no questions yet."); return; }
      setActive({ ...d, questions: qs });
      setAnswers({}); setCurrent(0); setResult(null);
      // Prefer the server's remaining time (resumes the real countdown on reopen);
      // fall back to full duration only when the server doesn't enforce timing.
      setTimeLeft(d?.remaining_seconds != null ? Math.max(0, Number(d.remaining_seconds)) : (Number(d?.duration)||60)*60);
      setView("take");
    } catch (e) { flash(e?.message || e?.data?.message || "Could not open this exam."); }
  };

  const brand = school?.name || "LearnersForge";
  const header = (
    <>
    <style>{G}</style>
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"12px 20px", background:C.surface, borderBottom:`1px solid ${C.border}` }}>
      <div style={{ display:"flex", alignItems:"center", gap:11 }}>
        {school?.logo_url
          ? <img src={school.logo_url} alt="" style={{ width:34, height:34, borderRadius:8, objectFit:"cover" }}/>
          : <div style={{ width:34, height:34, borderRadius:8, background:C.accent, display:"flex", alignItems:"center", justifyContent:"center", fontSize:17 }}>🎓</div>}
        <div><div style={{ fontSize:14, fontWeight:700 }}>{brand}</div><div style={{ fontSize:11, color:C.textMuted }}>Student Portal</div></div>
      </div>
      <div style={{ display:"flex", alignItems:"center", gap:12 }}>
        <div style={{ textAlign:"right" }}><div style={{ fontSize:13, fontWeight:600 }}>{user?.first_name} {user?.last_name}</div><div style={{ fontSize:11, color:C.textMuted }}>Student</div></div>
        <Btn variant="secondary" size="sm" onClick={onLogout}>↩ Logout</Btn>
      </div>
    </div>
    </>
  );

  // ── Taking an exam ──
  if (view === "take" && active) {
    if (result) return (
      <div style={{ minHeight:"100vh", background:C.pageBg, fontFamily:"Sora,sans-serif" }}>
        {header}
        <div style={{ display:"flex", flexDirection:"column", alignItems:"center", padding:"60px 20px", textAlign:"center" }}>
          <div style={{ fontSize:54 }}>✅</div>
          <h2 style={{ fontSize:21, fontWeight:700, marginTop:12 }}>Exam Submitted</h2>
          <p style={{ color:C.textMid, marginTop:6, fontSize:13, maxWidth:440 }}>Your answers for <strong>{active.title}</strong> have been recorded.</p>
          {result?.score_visible ? (
            <div style={{ marginTop:22, padding:"20px 30px", borderRadius:14, background:C.accentLight, textAlign:"center" }}>
              <div style={{ fontSize:32, fontWeight:800, color:C.accentDark }}>{result.score} / {result.max_score}</div>
              <div style={{ fontSize:12, color:C.textMid, marginTop:4 }}>{result.needs_review ? "Objective score — essay/short answers pending teacher review" : "Auto-graded score"}</div>
            </div>
          ) : (
            <div style={{ marginTop:22, padding:"16px 24px", borderRadius:12, background:"#F8FAFC", fontSize:13, color:C.textMid, maxWidth:440 }}>
              Your score will be available once your teacher releases results.
            </div>
          )}
          <Btn onClick={() => { setView("list"); setActive(null); setResult(null); setTab("results"); }} variant="primary" style={{ marginTop:26 }}>View My Results</Btn>
        </div>
        {toast && <div style={{ position:"fixed", bottom:26, right:26, zIndex:2000, background:C.navy, color:"#fff", padding:"11px 18px", borderRadius:11, fontSize:12, fontWeight:600 }}>{toast}</div>}
      </div>
    );

    const q = active.questions[current];
    const answered = Object.keys(answers).length;
    return (
      <div style={{ minHeight:"100vh", background:C.pageBg, fontFamily:"Sora,sans-serif" }}>
        {header}
        <div style={{ maxWidth:920, margin:"0 auto", padding:22 }}>
          <div style={{ background:C.navy, borderRadius:12, padding:"13px 20px", display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
            <div><div style={{ color:"#fff", fontSize:14, fontWeight:700 }}>{active.title}</div><div style={{ color:"#8DA4C0", fontSize:11, marginTop:2 }}>{active.questions.length} Questions · {active.duration} Minutes</div></div>
            <div style={{ display:"flex", gap:16, alignItems:"center" }}>
              <div style={{ textAlign:"center" }}><div style={{ color:"#8DA4C0", fontSize:9, textTransform:"uppercase" }}>Answered</div><div style={{ color:"#fff", fontSize:17, fontWeight:700 }}>{answered}/{active.questions.length}</div></div>
              <div style={{ padding:"8px 16px", borderRadius:9, background:timeLeft<300?C.coral+"22":C.accent+"22", border:`2px solid ${timeLeft<300?C.coral:C.accent}` }}>
                <div style={{ color:timeLeft<300?C.coral:C.accent, fontSize:22, fontWeight:700, fontFamily:"JetBrains Mono,monospace" }}>{fmt(timeLeft)}</div>
              </div>
            </div>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 190px", gap:16 }}>
            <Card>
              <div style={{ display:"flex", gap:7, alignItems:"center", marginBottom:16 }}>
                <span style={{ fontSize:12, fontWeight:700, color:C.textMuted }}>Q{current+1} of {active.questions.length}</span>
                <Badge color={q.type==="mcq"?"blue":q.type==="short"?"green":"purple"} size="sm">{(q.type||"").toUpperCase()}</Badge>
                <span style={{ fontSize:11, color:C.textMuted }}>{q.marks} mark{q.marks>1?"s":""}</span>
              </div>
              <div style={{ fontSize:15, lineHeight:1.7, marginBottom:20, padding:"13px 16px", background:"#F8FAFC", borderRadius:10, borderLeft:`3px solid ${C.accent}` }}>{q.question}</div>
              {q.type==="mcq" && (
                <div style={{ display:"flex", flexDirection:"column", gap:9 }}>
                  {optsOf(q.options).map((opt,oi) => (
                    <button key={oi} onClick={() => setAnswers(p => ({...p,[q.id]:oi}))}
                      style={{ padding:"11px 15px", borderRadius:9, border:`2px solid ${answers[q.id]===oi?C.accent:C.border}`, background:answers[q.id]===oi?C.accentLight:C.surface, cursor:"pointer", display:"flex", alignItems:"center", gap:12 }}>
                      <div style={{ width:26, height:26, borderRadius:"50%", border:`2px solid ${answers[q.id]===oi?C.accent:C.borderDark}`, background:answers[q.id]===oi?C.accent:"transparent", display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:700, color:answers[q.id]===oi?"#fff":C.textMid, flexShrink:0 }}>{["A","B","C","D","E"][oi]||oi+1}</div>
                      <span style={{ fontSize:13, color:answers[q.id]===oi?C.accentDark:C.text, fontWeight:answers[q.id]===oi?600:400 }}>{opt}</span>
                    </button>
                  ))}
                </div>
              )}
              {q.type==="tf" && (
                <div style={{ display:"flex", gap:9 }}>
                  {["True","False"].map((opt,oi) => (
                    <button key={oi} onClick={() => setAnswers(p => ({...p,[q.id]:oi}))}
                      style={{ flex:1, padding:"12px", borderRadius:9, border:`2px solid ${answers[q.id]===oi?C.accent:C.border}`, background:answers[q.id]===oi?C.accentLight:C.surface, cursor:"pointer", fontSize:13, fontWeight:600, color:answers[q.id]===oi?C.accentDark:C.text }}>{opt}</button>
                  ))}
                </div>
              )}
              {(q.type==="short"||q.type==="essay"||q.type==="fill") && (
                <textarea value={answers[q.id]||""} onChange={e => setAnswers(p => ({...p,[q.id]:e.target.value}))}
                  placeholder="Type your answer here…"
                  style={{ width:"100%", padding:"10px 13px", borderRadius:9, border:`1px solid ${C.border}`, fontSize:13, minHeight:q.type==="essay"?180:90, resize:"vertical", outline:"none", fontFamily:"Sora,sans-serif", lineHeight:1.7, color:C.text }}/>
              )}
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:20 }}>
                <Btn onClick={() => setCurrent(p => Math.max(0,p-1))} variant="secondary" disabled={current===0}>← Previous</Btn>
                {current < active.questions.length-1
                  ? <Btn onClick={() => setCurrent(p => p+1)} variant="primary">Next →</Btn>
                  : <Btn onClick={() => { if (window.confirm("Submit your exam? You cannot change answers after submitting.")) doSubmit(false); }} variant="navy" disabled={submitting}>{submitting?"Submitting…":"Submit Exam 🚀"}</Btn>}
              </div>
            </Card>
            <Card>
              <div style={{ fontSize:12, fontWeight:700, marginBottom:10 }}>Questions</div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                {active.questions.map((q2,i) => (
                  <button key={q2.id} onClick={() => setCurrent(i)}
                    style={{ width:32, height:32, borderRadius:7, border:`2px solid ${current===i?C.accent:answers[q2.id]!==undefined?C.accentDark:C.border}`, background:current===i||answers[q2.id]!==undefined?C.accentLight:C.surface, fontSize:11, fontWeight:700, cursor:"pointer", color:answers[q2.id]!==undefined?C.accentDark:C.textMid }}>{i+1}</button>
                ))}
              </div>
              <Btn onClick={() => { if (window.confirm("Submit your exam now?")) doSubmit(false); }} variant="primary" disabled={submitting} style={{ width:"100%", justifyContent:"center", marginTop:14 }}>Submit</Btn>
              <Btn onClick={() => { if (window.confirm("Leave the exam? Your answers won't be saved.")) { setView("list"); setActive(null); } }} variant="ghost" size="sm" style={{ width:"100%", justifyContent:"center", marginTop:8 }}>Exit</Btn>
            </Card>
          </div>
        </div>
        {toast && <div style={{ position:"fixed", bottom:26, right:26, zIndex:2000, background:C.navy, color:"#fff", padding:"11px 18px", borderRadius:11, fontSize:12, fontWeight:600 }}>{toast}</div>}
      </div>
    );
  }

  // ── Dashboard (exam list / results) ──
  return (
    <div style={{ minHeight:"100vh", background:C.pageBg, fontFamily:"Sora,sans-serif" }}>
      {header}
      <div style={{ maxWidth:920, margin:"0 auto", padding:22 }}>
        <div style={{ display:"flex", gap:8, marginBottom:18 }}>
          {[["exams","📝 My Exams"],["results","📊 My Results"],["assignments","📚 Assignments"]].map(([id,l]) => (
            <button key={id} onClick={() => { setTab(id); setReviewing(null); }} style={{ padding:"8px 16px", borderRadius:9, border:`1px solid ${tab===id?C.accent:C.border}`, background:tab===id?C.accentLight:C.surface, color:tab===id?C.accentDark:C.textMid, fontSize:13, fontWeight:600, cursor:"pointer" }}>{l}</button>
          ))}
        </div>

        {tab==="exams" && (loading ? (
          <Card style={{ textAlign:"center", color:C.textMuted, fontSize:13, padding:"44px" }}>Loading your exams…</Card>
        ) : exams.length===0 ? (
          <Card style={{ textAlign:"center", padding:"48px 16px" }}><div style={{ fontSize:34, marginBottom:10 }}>📭</div><div style={{ fontSize:15, fontWeight:700, marginBottom:6 }}>No exams available</div><div style={{ fontSize:13, color:C.textMid }}>You have no active exams right now. Check back later.</div></Card>
        ) : (
          <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
            {exams.map(e => (
              <Card key={e.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12 }}>
                <div>
                  <div style={{ fontSize:14, fontWeight:700 }}>{e.title}</div>
                  <div style={{ fontSize:11, color:C.textMuted, marginTop:2 }}>{[e.subject_name, e.exam_type].filter(Boolean).join(" · ")} · {e.question_count} questions · {e.duration} min</div>
                </div>
                {e.submitted ? (
                  <div style={{ textAlign:"right" }}>
                    <Badge color="green" size="sm">Submitted</Badge>
                    {e.score_visible && <div style={{ fontSize:13, fontWeight:700, marginTop:4 }}>{e.score}/{e.max_score}</div>}
                  </div>
                ) : (
                  <Btn variant="primary" onClick={() => startExam(e.id)}>Start Exam →</Btn>
                )}
              </Card>
            ))}
          </div>
        ))}

        {tab==="results" && reviewing && (
          <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12, flexWrap:"wrap" }}>
              <Btn onClick={() => setReviewing(null)} variant="secondary" size="sm">← Back to results</Btn>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:14, fontWeight:700 }}>{reviewing.submission?.exam_title}</div>
                <div style={{ fontSize:12, color:C.textMid }}>
                  {reviewing.submission?.subject_name} · Score <strong>{reviewing.submission?.score}/{reviewing.submission?.max_score}</strong>
                  {reviewing.submission?.needs_review ? <span style={{ color:C.amber }}> · some answers still under review</span> : null}
                </div>
              </div>
            </div>
            {(reviewing.questions || []).map((q,i) => (
              <Card key={q.id} style={{ borderLeft:`4px solid ${q.objective ? (q.is_correct?C.accent:C.coral) : C.purple}` }}>
                <div style={{ display:"flex", gap:7, alignItems:"center", marginBottom:6 }}>
                  <span style={{ fontSize:11, fontWeight:700, color:C.textMuted }}>Q{i+1}</span>
                  <Badge color={q.type==="mcq"?"blue":q.type==="tf"?"amber":q.type==="essay"?"purple":"green"} size="sm">{(q.type||"").toUpperCase()}</Badge>
                  <span style={{ fontSize:11, color:C.textMuted }}>{q.awarded ?? 0}/{q.marks} mk</span>
                </div>
                <div style={{ fontSize:14, fontWeight:600, marginBottom:9 }}>{q.question}</div>
                <div style={{ fontSize:12.5, color:C.textMid, marginBottom:5 }}>
                  <span style={{ color:C.textMuted }}>Your answer: </span>
                  <span style={{ whiteSpace:"pre-wrap", fontWeight:600, color:q.objective ? (q.is_correct?C.accentDark:C.coral) : C.text }}>{fmtAns(q, q.student_answer)}</span>
                  {q.objective && <span style={{ marginLeft:8, fontWeight:700, color:q.is_correct?C.accentDark:C.coral }}>{q.is_correct ? "✓" : "✗"}</span>}
                </div>
                {q.objective
                  ? (!q.is_correct && (
                      <div style={{ fontSize:12.5, color:C.accentDark }}>
                        <span style={{ color:C.textMuted }}>Correct answer: </span>
                        <span style={{ fontWeight:600 }}>{fmtAns(q, q.answer)}</span>
                      </div>
                    ))
                  : (
                      <div style={{ fontSize:11.5, color:C.textMuted, marginTop:3 }}>
                        {q.awarded === null ? "Awaiting teacher review." : `Awarded ${q.awarded} of ${q.marks} marks by your teacher.`}
                      </div>
                    )}
              </Card>
            ))}
            <Btn onClick={() => setReviewing(null)} variant="secondary" size="sm" style={{ alignSelf:"flex-start" }}>← Back to results</Btn>
          </div>
        )}

        {tab==="results" && !reviewing && (results.length===0 ? (
          <Card style={{ textAlign:"center", padding:"48px 16px" }}><div style={{ fontSize:34, marginBottom:10 }}>📊</div><div style={{ fontSize:15, fontWeight:700, marginBottom:6 }}>No results yet</div><div style={{ fontSize:13, color:C.textMid }}>Your submitted exams and scores will appear here.</div></Card>
        ) : (
          <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
            {results.map(r => (
              <Card key={r.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12 }}>
                <div>
                  <div style={{ fontSize:14, fontWeight:700 }}>{r.title}</div>
                  <div style={{ fontSize:11, color:C.textMuted, marginTop:2 }}>{[r.subject_name, r.exam_type].filter(Boolean).join(" · ")} · {r.submitted_at ? new Date(r.submitted_at).toLocaleDateString() : ""}</div>
                </div>
                <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                  <div style={{ textAlign:"right" }}>
                    {r.score_visible
                      ? <><div style={{ fontSize:16, fontWeight:800, color:C.accentDark }}>{r.score}/{r.max_score}</div>{r.needs_review ? <div style={{ fontSize:10, color:C.amber }}>review pending</div> : null}</>
                      : <Badge color="gray" size="sm">Pending release</Badge>}
                  </div>
                  {r.score_visible && (
                    <Btn variant="secondary" size="sm" onClick={() => openReview(r.id)} disabled={reviewBusy}>
                      {reviewBusy ? "Loading…" : "📝 Corrections"}
                    </Btn>
                  )}
                </div>
              </Card>
            ))}
          </div>
        ))}

        {tab==="assignments" && (assignments.length===0 ? (
          <Card style={{ textAlign:"center", padding:"48px 16px" }}><div style={{ fontSize:34, marginBottom:10 }}>📚</div><div style={{ fontSize:15, fontWeight:700, marginBottom:6 }}>No assignments</div><div style={{ fontSize:13, color:C.textMid }}>Assignments from your teachers will appear here.</div></Card>
        ) : (
          <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
            {assignments.map(a=>{
              const graded = a.marks!=null;
              const over = a.due_date && new Date(a.due_date) < new Date(new Date().toDateString());
              return (
              <Card key={a.id}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:10 }}>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:14, fontWeight:700 }}>{a.title}</div>
                    <div style={{ fontSize:11, color:C.textMuted, marginTop:2 }}>{[a.subject_name, a.due_date?`Due ${a.due_date}`:null, `${a.max_marks} marks`].filter(Boolean).join(" · ")}</div>
                    {a.instructions && <div style={{ fontSize:12, color:C.textMid, marginTop:6, whiteSpace:"pre-wrap" }}>{a.instructions}</div>}
                    {a.resource_url && <a href={a.resource_url} target="_blank" rel="noreferrer" style={{ fontSize:12, color:C.accentDark, display:"inline-block", marginTop:4 }}>🔗 Resource</a>}
                  </div>
                  <div style={{ textAlign:"right" }}>
                    {graded
                      ? <><div style={{ fontSize:16, fontWeight:800, color:C.accentDark }}>{a.marks}/{a.max_marks}</div><Badge color="green" size="sm">Graded</Badge></>
                      : a.submitted ? <Badge color="blue" size="sm">Submitted</Badge> : <Badge color={over?"red":"amber"} size="sm">{over?"Overdue":"Pending"}</Badge>}
                  </div>
                </div>
                {graded && a.feedback && <div style={{ marginTop:8, padding:"8px 11px", borderRadius:8, background:C.accentLight, fontSize:12 }}><strong>Feedback:</strong> {a.feedback}</div>}
                {!graded && <div style={{ display:"flex", justifyContent:"flex-end", marginTop:10 }}><Btn variant={a.submitted?"secondary":"primary"} size="sm" onClick={()=>setSubmitAsg(a)}>{a.submitted?"Edit Submission":"Submit"}</Btn></div>}
              </Card>
            );})}
          </div>
        ))}
      </div>
      {submitAsg && <AsgSubmitModal assignment={submitAsg} onClose={()=>setSubmitAsg(null)} onDone={()=>{setSubmitAsg(null); loadAssignments();}} flash={flash}/>}
      {toast && <div style={{ position:"fixed", bottom:26, right:26, zIndex:2000, background:C.navy, color:"#fff", padding:"11px 18px", borderRadius:11, fontSize:12, fontWeight:600 }}>{toast}</div>}
    </div>
  );
};

// Student's assignment submission (text answer + optional link).
const AsgSubmitModal = ({ assignment, onClose, onDone, flash }) => {
  const [content, setContent] = useState(assignment.content || "");
  const [link, setLink]       = useState(assignment.link_url || "");
  const [saving, setSaving]   = useState(false);
  const submit = async () => {
    if (!content.trim() && !link.trim()) { flash("Enter your answer or a link."); return; }
    setSaving(true);
    try { await submitMyAssignment({ assignment_id: assignment.id, content, link_url: link }); flash("Submitted."); onDone(); }
    catch (e) { flash(e?.message || e?.data?.message || "Could not submit."); setSaving(false); }
  };
  return (
    <Modal title={assignment.title} onClose={saving?()=>{}:onClose} width={540}>
      {assignment.instructions && <div style={{ fontSize:12, color:C.textMid, marginBottom:12, whiteSpace:"pre-wrap" }}>{assignment.instructions}</div>}
      <label style={{ fontSize:11, fontWeight:700, color:C.textMid, textTransform:"uppercase", letterSpacing:".4px", display:"block", marginBottom:4 }}>Your Answer</label>
      <textarea value={content} onChange={e=>setContent(e.target.value)} placeholder="Type your answer…"
        style={{ width:"100%", padding:"10px 13px", borderRadius:9, border:`1px solid ${C.border}`, fontSize:13, minHeight:140, resize:"vertical", outline:"none", fontFamily:"Sora,sans-serif", lineHeight:1.6, color:C.text }}/>
      <div style={{ marginTop:12 }}>
        <Input label="Attachment Link (optional)" value={link} onChange={setLink} placeholder="https://… (Google Doc, Drive, etc.)"/>
      </div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:16 }}>
        <Btn variant="secondary" onClick={onClose} disabled={saving}>Cancel</Btn>
        <Btn variant="primary" onClick={submit} disabled={saving}>{saving?"Submitting…":"Submit"}</Btn>
      </div>
    </Modal>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// APP SHELL
// ═══════════════════════════════════════════════════════════════════════════════
export default function App() {
  const [authed, setAuthed] = useState(() => !!localStorage.getItem('lf_token'));
  const [page,      setPage]      = useState("dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [school,    setSchool]    = useState(null);   // school name + logo for the app chrome
  const [examId,    setExamId]    = useState(null);   // exam being taken/previewed
  const [me,        setMe]        = useState(null);   // current user (for role-based routing)
  const [meLoading, setMeLoading] = useState(true);
  // Navigate. Generic navigation clears the selected exam so the sidebar "Take Exam"
  // always starts on the picker; openExam sets it directly and bypasses this.
  const isMobile = useIsMobile();
  const [mobileNav, setMobileNav] = useState(false);
  // Restricted = known non-admin staff (teacher/accountant). Students/parents are
  // routed to the portal earlier, so they never reach here.
  const restricted = !!me && !ADMIN_ROLES.includes(me.role);
  const isAccountant = me?.role === "accountant";
  const restrictedPages = isAccountant ? ACCOUNTANT_PAGES : TEACHER_PAGES;
  const restrictedHome  = isAccountant ? ACCOUNTANT_HOME : TEACHER_HOME;
  const allow = p => !restricted || restrictedPages.has(p);
  const go = p => { setExamId(null); setPage(allow(p) ? p : restrictedHome); };
  const handleNav = p => { setMobileNav(false); go(p); };   // sidebar/topbar nav also closes the mobile drawer
  const openExam = id => { setExamId(id); setPage("cbt-take"); };
  const openResults = id => { setExamId(id); setPage("cbt-results"); };

  useEffect(() => {
    const onUnauth = () => setAuthed(false);
    window.addEventListener('lf-unauthorized', onUnauth);
    return () => window.removeEventListener('lf-unauthorized', onUnauth);
  }, []);

  // Load the school's name/logo once signed in (refreshes when settings change via 'lf-school-updated').
  useEffect(() => {
    if (!authed) return;
    const load = () => getSchoolSettings().then(r => setSchool(r?.data ?? r)).catch(() => {});
    load();
    window.addEventListener('lf-school-updated', load);
    return () => window.removeEventListener('lf-school-updated', load);
  }, [authed]);

  // Load the current user once signed in — drives role-based routing.
  useEffect(() => {
    if (!authed) { setMe(null); setMeLoading(false); return; }
    setMeLoading(true);
    getMe().then(r => setMe(r?.data ?? r)).catch(() => setMe(null)).finally(() => setMeLoading(false));
  }, [authed]);

  const handleLogout = () => {
    localStorage.removeItem('lf_token');
    setAuthed(false);
    setMe(null);
    setPage("dashboard");
  };

  if (!authed) return <Login onSuccess={() => { setAuthed(true); setMeLoading(true); }}/>;

  if (meLoading) return (
    <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:C.pageBg, fontFamily:"Sora,sans-serif", color:C.textMid, gap:10 }}>
      <span style={{ width:16, height:16, borderRadius:"50%", border:`2px solid ${C.border}`, borderTopColor:C.accent, animation:"spin .8s linear infinite", display:"inline-block" }}/> Loading…
    </div>
  );

  // Students and parents get the exam-taking portal, not the admin console.
  if (me && (me.role === "student" || me.role === "parent"))
    return <StudentPortal user={me} school={school} onLogout={handleLogout}/>;

  const PAGES = {
    dashboard:   <Dashboard  onNav={go}/>,
    students:    <Students/>,
    staff:       <Staff/>,
    attendance:  <Attendance/>,
    grades:      <Grades/>,
    timetable:   <Timetable/>,
    cbt:         <CBTExams   onNav={go} onOpenExam={openExam} onOpenResults={openResults}/>,
    "cbt-create":<CBTCreate  onNav={go}/>,
    "cbt-take":  <CBTTake    onNav={go} examId={examId} onOpenExam={openExam}/>,
    "cbt-results":<CBTResults onNav={go} examId={examId}/>,
    "ai-tools":  <AITools/>,
    fees:        <Fees/>,
    messaging:   <Messaging/>,
    hostel:      <Hostel/>,
    inventory:        <Inventory/>,
    library:          <Library/>,
    settings:         <Settings/>,
    admissions:       <Admissions/>,
    "academic-mgmt":  <AcademicMgmt/>,
    "student-extras": <StudentExtras/>,
    transport:        <Transport/>,
    certificates:     <Certificates/>,
    "multi-branch":   <MultiBranch/>,
    cms:              <SchoolCMS/>,
    hr:               <HRModule/>,
    cctv:             <CCTVModule/>,
    "online-learning":<OnlineLearning/>,
    communications:   <Communications/>,
    analytics:        <Analytics/>,
  };

  return (
    <>
      <style>{G}</style>
      {(() => {
        const activePage = allow(page) ? page : restrictedHome;   // never render a page the role can't see
        return (
      <div style={{ display:"flex", minHeight:"100vh" }}>
        <Sidebar active={activePage} onNav={handleNav} collapsed={collapsed} setCollapsed={setCollapsed} school={school}
                 isMobile={isMobile} mobileOpen={mobileNav} onClose={()=>setMobileNav(false)}
                 allowed={restricted ? restrictedPages : null}/>
        <div style={{ flex:1, display:"flex", flexDirection:"column", minWidth:0 }}>
          <Topbar page={activePage} onNav={handleNav} onLogout={handleLogout} school={school} user={me}
                  isMobile={isMobile} onMenu={()=>setMobileNav(true)}/>
          <main style={{ flex:1, padding:isMobile?"14px 12px":22, overflowY:"auto" }}>
            {PAGES[activePage] || (restricted ? <Students/> : <Dashboard onNav={go}/>)}
          </main>
        </div>
      </div>
        );
      })()}
    </>
  );
}
