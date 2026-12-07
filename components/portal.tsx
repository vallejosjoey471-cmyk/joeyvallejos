'use client';
import {displayApplicationNumber} from '../lib/application-display-number';
import {useSuccessMessage} from '../lib/use-success-message';
import { matchesDashboardCard } from '../lib/dashboard-filter';
import { canViewApplication } from '../lib/application-access';
import {needsEngineeringEvaluation} from '../lib/engineering-queue';
import { isCurrentMpdcAssignment } from '../lib/mpdc-workflow';
import ApplicationQr from './application-qr';
import {adminPasswordHeaders,confirmAdminAction} from '../lib/admin-confirmation';
import {revisionApplicationRecords} from '../lib/revision-application-records';
import {resubmissionOffice} from '../lib/resubmission-office';
import {revisionUploadsComplete} from '../lib/revision-upload-readiness';
import RevisionPictureUpload from './revision-picture-upload';
import ClientReviewDocuments from './client-review-documents';
import SubmissionSuccess from './submission-success';
import {submitClientApplication} from '../lib/client-submission';
import NotificationPopover from './notification-popover';
import SidebarAccount from './sidebar-account';
import LoginLogs from './login-logs';
import MpdcReports from './mpdc-reports';
import DocumentActions from './document-actions';
import DocumentCopyGallery from './document-copy-gallery';
import {documentPreviewUrl} from '../lib/document-preview-url';
import {groupOfficeDocuments} from '../lib/office-document-groups';
import PreApplicationRequirements from './pre-application-requirements';
import {supportingDocumentKinds,buildingRequirements,occupancyRequirements,additionalBuildingRequirements} from '../lib/permit-requirements';
import {canViewDocumentKind} from '../lib/document-access';
import {documentSealScanLabel} from '../lib/document-seal-scan-label';
import {uploadFormat} from '../lib/upload-format';
import {assertDocumentCopyLimit} from '../lib/document-copy-limit';
import {loadRequirementFiles,saveRequirementFiles} from '../lib/permit-draft-files';
import PictureFileInput from './picture-file-input';
import SavedPermitOverview from './saved-permit-overview';

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Building2, LayoutDashboard, Files, FileCheck2, Activity, ClipboardCheck, MessageSquareText, CreditCard, Award, Users, ScrollText, ChartNoAxesCombined, Settings, Plus, Search, Bell, ChevronRight, ArrowUpRight, LogOut, ShieldCheck, Upload, FileText, Clock3, CircleCheck, ArrowRight, Menu, X, LoaderCircle, MapPin, UserRound, Download, Send, Check, Mail, LockKeyhole, RefreshCw, HelpCircle } from 'lucide-react';
import { getSupabase, isConfigured } from '../lib/supabase';
import EngineeringStatusUpdate from './engineering-status-update';
import { engineeringStatusAction } from '../lib/engineering-status';
import DocumentRevisionForm from './document-revision-form';
import {addDocumentRevisionReason,documentRevisionComments,type DocumentRevisionReason} from '../lib/document-revision';
import MpdcEvaluationForm from './mpdc-evaluation-form';
import {submitMpdcEvaluation} from '../lib/mpdc-evaluation';
import {isImageDocumentUrl} from '../lib/document-preview';
import {engineeringHistoryRecords,applicationOffices} from '../lib/engineering-history';
import EngineeringDashboard from './engineering-dashboard';
import EngineeringWorkspace from './engineering-workspace';
import EngineeringReports from './engineering-reports';
import MpdcDashboard from './mpdc-dashboard';
import MpdcWorkspace from './mpdc-workspace';
import MpdcEvaluationHistory from './mpdc-evaluation-history';
import AdminDashboard from './admin-dashboard';
import {type AdminReportName} from '../lib/admin-reports';
import AdminManagement from './admin-management';
import ClientDashboard from './client-dashboard';
import ClientProfile from './client-profile';
import ClientApplicationWizard from './client-application-wizard';
import UnifiedBuildingPermitForm from './unified-building-permit-form';
import OccupancyPermitForm from './occupancy-permit-form';
import PhoneRecovery from './phone-recovery';
import PhoneSignupVerification from './phone-signup-verification';
import LoginEmailInput from './login-email-input';
import NameInput from './name-input';

import { isStrongPassword, passwordRequirement } from '../lib/password-rules';
import { resolveLoginIdentifier } from '../lib/login-identifier';
import PhilippinePhoneInput from './philippine-phone-input';
import PasswordInput from './password-input';
import './engineering-dashboard.css';
import './mpdc-dashboard.css';
import './admin-dashboard.css';
import './client-dashboard.css';
import './notifications-page.css';

type Row = Record<string, any>;
type Role = 'admin' | 'engineering' | 'mpdc' | 'client';
const roleNames: Record<Role, string> = { admin: 'Admin', engineering: 'Engineering Office', mpdc: 'MPDC', client: 'Client' };
const navigation: Record<Role, string[]> = {
  admin: ['Dashboard', 'Revision Application', 'All Applications', 'User Management', 'Municipal Personnel', 'Administrators', 'Reports', 'Audit Logs', 'Login Logs', 'Notifications', 'Settings'],
  engineering: ['Dashboard', 'Application Ready for release', 'Revision Application', 'New Applications', 'Assigned Applications', 'Approved Permits', 'Uploaded Documents', 'Technical Evaluation', 'Revision Requests', 'Evaluation History', 'Notifications', 'Reports', 'Login Logs'],
  mpdc: ['Dashboard', 'Revision Application', 'Zoning & Land Use Evaluation', 'Evaluation History', 'Reports', 'Notifications', 'Login Logs'],
  client: ['Dashboard', 'My Applications', 'Apply for Building Permit', 'Notifications', 'My Profile'],
};
const icons = [LayoutDashboard, Files, FileCheck2, Activity, ClipboardCheck, MessageSquareText, CreditCard, Award, Users, ScrollText, ChartNoAxesCombined, Settings];
const date = (value: string | undefined) => value ? new Date(value).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const money = (value: number | undefined) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(value || 0);
function Badge({ children }: { children: string }) { const tone = /Released/i.test(children) ? 'released' : /Revision/i.test(children) ? 'red' : /Approved|Released|Passed|Compliant|Verified|Completed/i.test(children) && !/Not Compliant/.test(children) ? 'green' : /Payment|Pending|Draft/i.test(children) ? 'amber' : /Rejected|Not Compliant/i.test(children) ? 'red' : 'blue'; return <span className={`badge ${tone}`}>{children}</span>; }
function Empty({ title, description, children }: { title: string; description: string; children?: ReactNode }) { return <div className="empty"><div className="empty-icon"><Files size={22} /></div><h3>{title}</h3><p>{description}</p>{children}</div>; }
function Field({ label, name, type = 'text', required = true, value, full = false, options, min }: { label: string; name: string; type?: string; required?: boolean; value?: string; full?: boolean; options?: string[]; min?: number }) { return <label className={`field ${full ? 'full' : ''}`}><span>{label}{required && <span className="required-marker" aria-hidden="true"> *</span>}</span>{options ? <select name={name} required={required} defaultValue={value || ''}><option value="">Select an option</option>{options.map(x => <option key={x}>{x}</option>)}</select> : type === 'textarea' ? <textarea name={name} required={required} defaultValue={value} maxLength={5000} /> : type === 'tel' ? <PhilippinePhoneInput name={name} required={required} value={value} /> : type === 'password' ? <PasswordInput name={name} required={required} value={value} /> : <input name={name} type={type} required={required} defaultValue={value} min={min} step={type === 'number' ? name === 'project.floors' ? '1' : 'any' : undefined} maxLength={type === 'text' ? 500 : undefined} />}</label>; }
function Panel({ title, subtitle, children, action }: { title: string; subtitle?: string; children: ReactNode; action?: ReactNode }) { return <section className="panel"><div className="panel-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>{children}</section>; }
function Brand() { return <div className="brand"><img src="/assets/magallanes-logo.png" alt="Municipality of Magallanes logo" width={43} height={46} style={{objectFit:'contain',flexShrink:0}} /><div><strong>BuildTrack</strong><small>Municipality of Magallanes</small></div></div>; }

function AccessibleDialog({ children, onClose, locked = false, label, labelledBy, preview = false, permit = false, className = '' }: { children: ReactNode; onClose: () => void; locked?: boolean; label?: string; labelledBy?: string; preview?: boolean; permit?: boolean; className?: string }) {
  const dialog = useRef<HTMLDivElement>(null);
  const controls = useRef({ onClose, locked });
  controls.current = { onClose, locked };
  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () => Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]') || []).filter(el => el.getClientRects().length > 0);
    const frame = window.requestAnimationFrame(() => { (focusable()[0] || dialog.current)?.focus(); });
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !controls.current.locked) { event.preventDefault(); controls.current.onClose(); }
      if (event.key !== 'Tab') return;
      const elements = focusable(); const first = elements[0]; const last = elements[elements.length - 1];
      if (!first) { event.preventDefault(); dialog.current?.focus(); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !dialog.current?.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    const containFocus = (event: FocusEvent) => { if (!dialog.current?.contains(event.target as Node)) (focusable()[0] || dialog.current)?.focus(); };
    document.addEventListener('keydown', keydown); document.addEventListener('focusin', containFocus);
    return () => { window.cancelAnimationFrame(frame); document.removeEventListener('keydown', keydown); document.removeEventListener('focusin', containFocus); document.body.style.overflow = previousOverflow; if (trigger?.isConnected) trigger.focus(); };
  }, []);
  return <div className="modal-backdrop"><div ref={dialog} className={`modal ${preview ? 'preview-modal' : ''} ${permit ? 'permit-modal' : ''} ${className}`} role="dialog" aria-modal="true" aria-label={label} aria-labelledby={labelledBy} tabIndex={-1}>{children}</div></div>;
}

export default function Portal() {
  const [profile, setProfile] = useState<Row | null>(null);
  const activeProfile=useRef<Row|null>(null);activeProfile.current=profile;
  const [submissionReceipt,setSubmissionReceipt]=useState<{ownerId:string;application:Row}|null>(null);
  const receiptVersion=useRef(0);const receiptActive=useRef(false);
  function dismissSubmissionReceipt(){receiptVersion.current++;receiptActive.current=false;setSubmissionReceipt(null);}
  useEffect(()=>{dismissSubmissionReceipt();},[profile?.id]);
  const [loading, setLoading] = useState(true);
  const [sessionRestoreFailed,setSessionRestoreFailed]=useState(false);
  const [authMode, setAuthMode] = useState<'home' | 'login' | 'register' | 'reset'>('home');
  const [registrationStep, setRegistrationStep] = useState(1);
  useEffect(() => { setRegistrationStep(1); }, [authMode]);
  const [loginPasswordError, setLoginPasswordError] = useState('');
  const [signupPhone,setSignupPhone]=useState('');
  const [signupPending,setSignupPending]=useState<{details:Record<string,string>;challengeId:string}|null>(null);
  const recoveryMode = useRef(false);
  recoveryMode.current = authMode === 'reset';
  const [page, setPage] = useState('Dashboard');
  const [adminUserRole,setAdminUserRole]=useState('');
  const [adminReport,setAdminReport]=useState<AdminReportName>('Permit Application Summary');
  const [historyResult,setHistoryResult]=useState('All');
  const [permitType,setPermitType]=useState<'Building Permit'|'Occupancy Permit'|null>(null);
  const [requirementsType,setRequirementsType]=useState<'Building Permit'|'Occupancy Permit'|null>(null);
  const [requirementFiles,setRequirementFiles]=useState<Record<string,File[]>>({});
  const [draftFilesOwner,setDraftFilesOwner]=useState<string|null>(null);
  const draftOwner=useRef<string|null>(null);draftOwner.current=profile?.id||null;
  const [occupancyDraft,setOccupancyDraft]=useState<Row|undefined>(undefined);
  const [buildingDraft,setBuildingDraft]=useState<Row|undefined>(undefined);
  const restoredDraftUser=useRef<string|null>(null);
  useEffect(()=>{
    if(!profile){restoredDraftUser.current=null;setOccupancyDraft(undefined);setBuildingDraft(undefined);setRequirementFiles({});setDraftFilesOwner(null);return;}
    if(profile.role!=='client'||restoredDraftUser.current===profile.id)return;
    restoredDraftUser.current=profile.id;
    try{
      const stored=localStorage.getItem('permit-form-draft:'+profile.id);
      if(!stored)return;
      const saved=JSON.parse(stored);
      if(saved.version!==1)return;
      setOccupancyDraft(saved.occupancy);setBuildingDraft(saved.building);

    }catch{setError('Unable to restore the form draft from this browser.');}
  },[profile?.id]);
  useEffect(()=>{
    if(!profile||profile.role!=='client')return;
    const ownerId=profile.id;let active=true;setDraftFilesOwner(null);setRequirementFiles({});
    void loadRequirementFiles(ownerId).then(files=>{if(active&&draftOwner.current===ownerId)setRequirementFiles(files);}).catch(()=>{if(active)setError('Unable to restore draft pictures. Check that browser storage is enabled.');}).finally(()=>{if(active)setDraftFilesOwner(ownerId);});
    return()=>{active=false;};
  },[profile?.id]);
  function rememberApplicationStage(type:'Building Permit'|'Occupancy Permit',stage:'requirements'|'form'){
    if(!profile)return;
    const key='permit-form-draft:'+profile.id;
    const previous=JSON.parse(localStorage.getItem(key)||'{}');
    localStorage.setItem(key,JSON.stringify({...previous,version:1,active:type,stage,occupancy:occupancyDraft,building:buildingDraft}));
  }
  function saveFormDraft(type:'Building Permit'|'Occupancy Permit',draft:Row){
    if(type==='Occupancy Permit')setOccupancyDraft(draft);else setBuildingDraft(draft);
    if(!profile)return;
    try{localStorage.setItem('permit-form-draft:'+profile.id,JSON.stringify({version:1,active:type,stage:'form',occupancy:type==='Occupancy Permit'?draft:occupancyDraft,building:type==='Building Permit'?draft:buildingDraft}));}
    catch{setError('Browser could not save your form draft. Keep this page open until the application is saved.');}
  }
  function clearSavedFormDraft(type:'Building Permit'|'Occupancy Permit'){
    if(type==='Occupancy Permit')setOccupancyDraft(undefined);else setBuildingDraft(undefined);
    if(!profile)return;
    try{
      localStorage.removeItem('permit-saved-application:'+profile.id+':'+type);
      const other=type==='Occupancy Permit'?buildingDraft:occupancyDraft;
      if(other)localStorage.setItem('permit-form-draft:'+profile.id,JSON.stringify({version:1,active:null,occupancy:type==='Occupancy Permit'?undefined:other,building:type==='Building Permit'?undefined:other}));
      else localStorage.removeItem('permit-form-draft:'+profile.id);
    }catch{setError('Application saved, but the browser draft could not be cleared.');}
  }
  const [applicationRecords, setApps] = useState<Row[]>([]);
  const [notifications, setNotifications] = useState<Row[]>([]);
  const [notificationsOpen,setNotificationsOpen]=useState(false);
  useEffect(()=>{setNotificationsOpen(false);},[profile?.id]);
  const [officeRevisions,setOfficeRevisions]=useState<Row[]>([]);
  const [officeEvaluations, setOfficeEvaluations] = useState<Row[]>([]);
  const [engineeringHistory,setEngineeringHistory]=useState<Row[]>([]);
  const [selectedRecord, setSelected] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Record<string, Row[]>>({});
  const [detailTab, setDetailTab] = useState('Overview');
  const [documentRevisionTarget,setDocumentRevisionTarget]=useState<{applicationId:string;reviewerId:string;document:Row}|null>(null);
  const [revisionUploadsBusy,setRevisionUploadsBusy]=useState<Record<string,boolean>>({});
  const [revisionReasons,setRevisionReasons]=useState<DocumentRevisionReason[]>([]);
  const [documentGroupKind,setDocumentGroupKind]=useState<string|null>(null);
  const [previewDocumentId,setPreviewDocumentId]=useState<string|null>(null);
  useEffect(()=>{setDocumentRevisionTarget(null);setRevisionReasons([]);setRevisionUploadsBusy({});setPreviewDocumentId(null);setDocumentGroupKind(null);},[selectedRecord?.id,profile?.id]);
  const [qrApplicationId,setQrApplicationId]=useState<string|null>(null);
  useEffect(()=>{setQrApplicationId(null);},[selectedRecord?.id,profile?.id]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useSuccessMessage(['admin','engineering','mpdc'].includes(profile?.role||''));
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All statuses');
  const [mobile, setMobile] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [engineeringFormId, setEngineeringFormId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; description: string; run: () => Promise<void>;actionLabel?:string } | null>(null);
  const [adminReloadKey,setAdminReloadKey]=useState(0);
  const [progress, setProgress] = useState<number | null>(null);
  const role = (profile?.role || 'client') as Role;
  const apps = applicationRecords.filter(application => canViewApplication(role, profile?.id, application));
  const selected = selectedRecord && canViewApplication(role, profile?.id, selectedRecord) ? selectedRecord : null;
  useEffect(()=>{
    if(!['client','engineering','mpdc'].includes(role)||!profile?.id)return;
    let active=true;
    async function checkAccountAccess(){if(document.visibilityState==='hidden')return;const client=getSupabase();const result=await client.auth.getUser();if(active&&(result.data.user?.app_metadata?.client_access?.blocked||result.data.user?.app_metadata?.personnel_access?.blocked||result.error?.code==='user_banned')){await client.auth.signOut({scope:'local'});if(active){setProfile(null);setSelected(null);setError('This account is blocked or deactivated. Please contact the municipal office.');}}}
    const interval=window.setInterval(()=>void checkAccountAccess(),30000);const onVisible=()=>void checkAccountAccess();document.addEventListener('visibilitychange',onVisible);
    return()=>{active=false;window.clearInterval(interval);document.removeEventListener('visibilitychange',onVisible);};
  },[role,profile?.id]);
  function documentReviewPriority(document:Row){
    if(role!=='engineering')return 0;
    const requirement=[...buildingRequirements,...additionalBuildingRequirements,...occupancyRequirements].find(item=>item.kind===document.kind);
    const label=requirement?.label||document.kind||'';
    return /sealed|notarized/i.test(label)?0:/signed|signature/i.test(label)?1:2;
  }
  const supportingDocuments=(detail.document_versions || []).filter(document=>canViewDocumentKind(role,document.kind)&&!['permit','payment_proof'].includes(document.kind)&&!(['client','engineering'].includes(role)&&document.kind==='Building Permit Application Form')).sort((a,b)=>documentReviewPriority(a)-documentReviewPriority(b)); 
  function latestSupportingVersion(document:Row){
    return supportingDocuments.filter(version=>version.document_id===document.id||(!version.document_id&&version.kind===document.kind)).sort((a,b)=>Number(b.version||0)-Number(a.version||0)||String(b.created_at||'').localeCompare(String(a.created_at||'')))[0];
  }
  const documentRequirements=selected?.project?.permit_type==='Occupancy Permit'?occupancyRequirements:[...buildingRequirements,...additionalBuildingRequirements];
  const officeDocumentKinds=['engineering','mpdc'].includes(role)?documentRequirements.filter(item=>item.kind&&canViewDocumentKind(role,item.kind)).map(item=>item.kind!):[];
  const officeDocumentGroups=groupOfficeDocuments((detail.application_documents||[]).filter(document=>canViewDocumentKind(role,document.kind)&&!['permit','payment_proof','Building Permit Application Form'].includes(document.kind)),supportingDocuments,officeDocumentKinds).sort((a,b)=>documentReviewPriority(a)-documentReviewPriority(b));
  const viewedDocumentGroup=officeDocumentGroups.find(group=>group.kind===documentGroupKind);
  const db = isConfigured ? getSupabase() : null;
  const smsWarning=useRef('');const smsSent=useRef(false);
  const notify = (message: string) => { setSuccess(message+(smsWarning.current?'\n'+smsWarning.current:''));smsWarning.current='';setError(''); };
  const fail = (e: unknown) => { setError(e instanceof Error ? e.message : String((e as Row)?.message || e)); setSuccess(''); };
  const refresh = useCallback(async () => {
    if (!isConfigured) { setLoading(false); return; }
    if (recoveryMode.current) { setLoading(false); return; }
    const client = getSupabase();
    try {
      setSessionRestoreFailed(false);
      let checked=await client.auth.getUser();
      for(let attempt=0;checked.error&&checked.error.name!=='AuthSessionMissingError'&&checked.error.status!==401&&checked.error.status!==403&&attempt<2;attempt++){await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));checked=await client.auth.getUser();}
      if(checked.error&&checked.error.name!=='AuthSessionMissingError'){setSessionRestoreFailed(true);throw new Error('Unable to restore your session. Check your connection and try again.');}
      const user=checked.data.user;
      if (!user) { setProfile(null);setApps([]);setSelected(null);setDetail({});setNotifications([]);setPreview(null); setLoading(false); return; }
      if(user.app_metadata?.client_access?.blocked||user.app_metadata?.personnel_access?.blocked){await client.auth.signOut({scope:'local'});setProfile(null);setError('This account is blocked or deactivated. Please contact the municipal office.');setLoading(false);return;}
      const pr = await client.from('profiles').select('*').eq('id', user.id).single();
      if (pr.error) throw pr.error;
      setProfile({ ...pr.data, username: user.user_metadata?.username || (user.email?.endsWith('@clients.magallanes.invalid') ? user.email.split('@')[0] : '') || pr.data.username || '', email: user.user_metadata?.internal_login_identity ? '' : user.email });
      const authenticatedUserId = user.id;
      async function allApplications(){
        const rows:Row[]=[];
        for(let offset=0;;offset+=1000){
          let query=client.from('applications').select('*').order('created_at',{ascending:false}).order('id',{ascending:false});
          if(pr.data.role==='client')query=query.eq('applicant_id',authenticatedUserId);
          if(pr.data.role==='admin')query=query.neq('status','Draft');
          const result=await query.range(offset,offset+999);if(result.error)return {data:null,error:result.error};rows.push(...(result.data||[]));if((result.data||[]).length<1000)return {data:rows,error:null};
        }
      }
      async function allNotifications(){
        const data:Row[]=[];
        for(let offset=0;;offset+=1000){
          const result=await client.from('notifications').select('*').eq('user_id',authenticatedUserId).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+999);
          if(result.error)return {data:[],error:result.error};
          data.push(...result.data);
          if(result.data.length<1000)return {data,error:null};
        }
      }
      async function allOfficeReviews(){
        if(!['engineering','mpdc'].includes(pr.data.role))return {data:[],error:null};
        const data:Row[]=[];
        for(let offset=0;;offset+=1000){const result=await client.from('evaluations').select('*').eq('office',pr.data.role).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+999);if(result.error)return {data:[],error:result.error};data.push(...result.data);if(result.data.length<1000)return {data,error:null};}
      }
      const [applications, notes, officeReviews] = await Promise.all([allApplications(), allNotifications(), allOfficeReviews()]);
      if (applications.error) throw applications.error;
      if (notes.error) throw notes.error;
      if (officeReviews.error) throw officeReviews.error;
      const currentSession = await client.auth.getSession();
      if(currentSession.data.session?.user.id !== user.id) return;
      if(['admin','engineering','mpdc'].includes(pr.data.role)){let query=client.from('revision_requests').select('*').order('created_at',{ascending:false});const revisions=await query;if(revisions.error)throw revisions.error;setOfficeRevisions(revisionApplicationRecords(applications.data||[],revisions.data||[],pr.data.role));}else setOfficeRevisions([]);
      setOfficeEvaluations(officeReviews.data || []);
      setEngineeringHistory(pr.data.role==='engineering'?engineeringHistoryRecords(officeReviews.data||[]):[]);
      const resumed=(applications.data||[]).filter(item=>item.status==='Resubmitted');
      const revisionRoutes:Row[]=[];
      for(let offset=0;offset<resumed.length;offset+=100){const result=await client.from('revision_requests').select('application_id,office,resolved_at').in('application_id',resumed.slice(offset,offset+100).map(item=>item.id)).not('resolved_at','is',null);if(result.error)throw result.error;revisionRoutes.push(...(result.data||[]));}
      if((await client.auth.getSession()).data.session?.user.id!==authenticatedUserId)return;
      setApps((applications.data||[]).map(item=>({...item,current_office:resubmissionOffice(item,revisionRoutes)}))); if(pr.data.role==='admin')setSelected(current=>current?.status==='Draft'?null:current); setNotifications((notes.data||[]).filter(note=>pr.data.role!=='engineering'||note.title!=='Signed papers returned')); setAdminReloadKey(current=>current+1);
    } catch (e) { fail(e); } finally { setLoading(false); }
  }, []);
  useEffect(() => { const authError = new URLSearchParams(window.location.search).get('auth_error'); if (authError) setError(authError); }, []);
  useEffect(() => { void refresh(); if (!isConfigured) return; const client = getSupabase(); const { data } = client.auth.onAuthStateChange(() => { setTimeout(() => { void refresh(); }, 0); }); return () => data.subscription.unsubscribe(); }, [refresh]);
  useEffect(() => { if (!profile || !db) return; const channel = db.channel(`portal-${profile.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` }, () => { void refresh(); }).on('postgres_changes', { event: '*', schema: 'public', table: 'applications' }, () => { void refresh(); }).on('postgres_changes', { event: '*', schema: 'public', table: 'evaluations' }, () => { void refresh(); }).subscribe(); return () => { void db.removeChannel(channel); }; }, [profile?.id, refresh]);
  async function loadDetail(app: Row) {
    if(!canViewApplication(role, profile?.id, app)){setSelected(null);setDetail({});fail(new Error('This application does not belong to your account.'));return;}
    if(role==='admin'&&app.status==='Draft'){setSelected(null);return;}
    if (!db) return; setSuccess(''); setEngineeringFormId(null); setBusy(true);
    try {
      const names = ['application_documents', 'document_versions', 'evaluations', 'revision_requests', 'application_status_history', 'payments', 'permits'];
      const results = await Promise.all(names.map(name => db.from(name).select('*').eq('application_id', app.id).order('created_at', { ascending: false })));
      const result: Record<string, Row[]> = {};
      results.forEach((r, i) => { if (r.error) throw r.error; result[names[i]] = ['application_documents','document_versions'].includes(names[i]) ? (r.data||[]).filter(document=>canViewDocumentKind(role,document.kind)) : r.data || []; });
      const detailSession = await db.auth.getSession();
      if(detailSession.data.session?.user.id !== profile?.id) return;
      setDetailTab(current=>['Payments','Permit'].includes(current)?'Overview':current); setDetail(result); setSelected({...app,current_office:resubmissionOffice(app,result.revision_requests||[])});if(role==='client'&&app.status==='For Revision')setDetailTab('Documents');
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function runTask(task: () => Promise<void>) { setBusy(true); setError(''); setSuccess(''); try { await task(); } catch (e) { fail(e); } finally { setBusy(false); } }
  async function rpc(name:string,args:Row){
    if(!db)throw new Error('Configure Supabase first.');if(role==='admin'&&name!=='log_session')await confirmAdminAction();const result=await db.rpc(name,args);if(result.error)throw result.error;
    smsWarning.current='';smsSent.current=false;
    if((name==='workflow_action'&&args.action==='request_revision')||(name==='paper_handover'&&args.action==='return_from_mayor')){
      try{const session=await db.auth.getSession();if(!session.data.session)throw new Error('Sign in required');const response=await fetch('/api/sms/process',{method:'POST',headers:{Authorization:'Bearer '+session.data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({applicationId:args.app_id})});const sms=await response.json();smsSent.current=response.ok&&sms.accepted>0;if(!response.ok||sms.warning)smsWarning.current=/not enabled|not configured/i.test(String(sms.warning||''))?'SMS notifications are unavailable. Please contact the client directly about this update.':'SMS delivery to the client could not be confirmed. Please contact the client directly if needed.';}catch{smsWarning.current='SMS delivery to the client could not be confirmed. Please contact the client directly if needed.';}
    }
    return result.data;
  }
  function finishRevisionSave(message='Revision request saved. The client can view the required corrections in their account.'){setSelected(null);setEngineeringFormId(null);setPreview(null);setDocumentRevisionTarget(null);setRevisionReasons([]);setDetailTab('Overview');setPage(role==='mpdc'?'Zoning & Land Use Evaluation':'New Applications');notify(message);}
  async function workflow(action: string, payload: Row = {}) { if (!selected) return; if(role==='client'&&action==='resubmit')throw new Error('Please bring your application to the requesting office for confirmation.'); await rpc('workflow_action', { app_id: selected.id, action, payload }); const updateMessage=action==='request_revision'?'Revision request saved. The client can view the required corrections in their account.':'Application status updated successfully.'; if(action==='request_revision')setRevisionReasons([]); await refresh(); if(role==='engineering'&&action==='evaluate'&&payload.status==='Passed'){finishRevisionSave('Application passed to MPDC successfully.');return;} if(action==='request_revision'&&['engineering','mpdc'].includes(role)){finishRevisionSave();return;} if (role === 'engineering' && ['New Applications','Assigned Applications','Revision Application'].includes(page) && ['evaluate','request_revision'].includes(action)) { setSelected(null); setEngineeringFormId(null); setPreview(null); setDetailTab('Overview'); notify(updateMessage); return; } const r = await db!.from('applications').select('*').eq('id', selected.id).single(); if (r.error) throw r.error; await loadDetail(r.data); notify(updateMessage); }
  async function saveMpdcEvaluation(form:FormData){
    if(!selected||role!=='mpdc')throw new Error('Select an application for MPDC review.');
    const applicationId=selected.id;
    const forwarded=await submitMpdcEvaluation(applicationId,String(form.get('status')||''),String(form.get('comments')||''),rpc);
    setRevisionReasons([]);
    if(forwarded){await refresh();finishRevisionSave("Application passed to the Mayor's Office successfully");return;}
    if(String(form.get('status'))==='Revision'){await refresh();finishRevisionSave();return;}
    const result=await db!.from('applications').select('*').eq('id',applicationId).single();
    if(result.error)throw result.error;
    await refresh();await loadDetail(result.data);
    notify(forwarded?'Compliant evaluation saved. Application forwarded to the Mayor’s Office for review and signing.':String(form.get('status'))==='Revision'?'Revision request saved. The client can view the required corrections in their account.':'Evaluation saved successfully.');
  }
  async function saveEngineeringApplicationForm(form:FormData){
    if(!selected||!['engineering','mpdc'].includes(role)||!db)throw new Error('Engineering or MPDC access is required to edit this application form.');
    const sections:Row={applicant:{},project:{},property:{}};
    const present=new Set<string>();
    for(const [name,value] of form.entries()){
      if(typeof value!=='string')continue;
      const [section,key]=name.split('.');
      if(section in sections&&key){sections[section][key]=value;present.add(name);}
    }
    for(const name of ['applicant','project','property']){
      const current=selected[name]&&typeof selected[name]==='object'?selected[name]:{};
      for(const key of Object.keys(current))if(!present.has(`${name}.${key}`))sections[name][key]=current[key];
      sections[name]={...current,...sections[name]};
    }
    const result=await db.rpc('office_update_application_form',{app_id:selected.id,office_role:role,applicant_data:sections.applicant,project_data:sections.project,property_data:sections.property});
    if(result.error)throw result.error;
    const refreshed=await db.from('applications').select('*').eq('id',selected.id).single();
    if(refreshed.error)throw refreshed.error;
    await refresh();await loadDetail(refreshed.data);setEngineeringFormId(selected.id);notify('Engineering application details saved.');
  }
  async function markNotificationsRead(onlyIds?: string[]) {
    if (!db || !profile) return;
    const ids = notifications.filter(note => !note.read_at && (!onlyIds || onlyIds.includes(note.id))).map(note => note.id);
    if (!ids.length) return;
    const readAt = new Date().toISOString();
    try {
      const result = await db.from('notifications').update({read_at:readAt}).eq('user_id',profile.id).in('id',ids).is('read_at',null);
      if (result.error) throw result.error;
      setNotifications(current => current.map(note => ids.includes(note.id) ? {...note,read_at:note.read_at || readAt} : note));
    } catch (error) { fail(error); }
  }
  function navigate(next: string) { setAdminReport('Permit Application Summary'); if(role==='mpdc'&&next==='Assigned Applications')next='Zoning & Land Use Evaluation'; if(role==='mpdc'&&['Evaluation History','Reviewed Applications','Revision Requests','Search / Track'].includes(next)){setHistoryResult(next==='Revision Requests'?'Revision':'All');next='Evaluation History';} if(role==='engineering'&&next==='Assigned Applications')next='New Applications';  const userGroups:Record<string,string>={'Municipal Personnel':'municipal','Administrators':'admin'}; setAdminUserRole(role==='admin'?(userGroups[next]||''):''); if(role==='admin'&&userGroups[next])next='User Management'; if (next === 'Notifications' && !['engineering','mpdc','admin'].includes(role)) void markNotificationsRead(); setPage(next); setEngineeringFormId(null); setPermitType(null); setRequirementsType(null); setSelected(null); setSearch(''); setFilter(role === 'engineering' && next === 'New Applications' ? 'Permit Type' : 'All statuses'); if (window.matchMedia('(max-width: 950px)').matches) setMobile(false); setError(''); setSuccess(''); }
  async function authenticate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (authMode === 'register' && registrationStep === 1) {
      const inputs = e.currentTarget.querySelectorAll<HTMLInputElement>('[data-registration-personal] input');
      for (const input of inputs) { if (!input.reportValidity()) return; }
      setRegistrationStep(2); return;
    }
    const data = new FormData(e.currentTarget);
    setLoginPasswordError('');
    await runTask(async () => {
      if (!db) throw new Error('The Supabase connection has not been configured. Follow the project setup instructions.');
      const email = String(data.get('email') || '').trim(); const password = String(data.get('password') || '');
      if (authMode === 'reset') { const r = await db.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/auth/reset' }); if (r.error) throw r.error; notify('Password reset instructions have been sent to your email.'); return; }
      if (authMode === 'register') {
        const firstName=String(data.get('first_name')||'').trim();
        const middleName=String(data.get('middle_name')||'').trim();
        const lastName=String(data.get('last_name')||'').trim();
        if(!firstName||!lastName)throw new Error('First name and last name are required.');
        if (password !== data.get('confirm')) throw new Error('Your passwords do not match.');
        if (!isStrongPassword(password)) throw new Error(passwordRequirement);
        const contact=String(data.get('contact_number')||'');
        {
          const details={first_name:firstName,middle_name:middleName,last_name:lastName,contact_number:contact,username:String(data.get('username')||''),password,confirm:String(data.get('confirm')||'')};
          const response=await fetch('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...details,action:'send'})});
          const result=await response.json();if(!response.ok)throw new Error(result.error||'Registration failed.');
          setSignupPending({details,challengeId:result.challengeId});setSignupPhone(contact);return;
        }
      } else { if(/^(?:\+63|0)?9\d{9}$/.test(email)){const response=await fetch('/api/auth/client-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:email,password})});const result=await response.json();if(!response.ok){setLoginPasswordError(result.error||'Unable to sign in.');return;}window.location.assign('/');return;} const identifier=resolveLoginIdentifier(email); const r = await db.auth.signInWithPassword(identifier.startsWith('+')?{phone:identifier,password}:{email:identifier,password}); if (r.error) { if(r.error.code==='user_banned'){setLoginPasswordError('This account is blocked or deactivated. Please contact the municipal office.');return;}if(r.error.code==='invalid_credentials'){setLoginPasswordError('Incorrect username or password. Please check your credentials.');return;} throw r.error; } await rpc('log_session', { event: 'Login' }); await refresh(); }
    });
  }
  async function signOut() {  await runTask(async () => { await rpc('log_session', { event: 'Logout' }); const r = await db!.auth.signOut(); if (r.error) throw r.error; setProfile(null); setOccupancyDraft(undefined); setApps([]); setSelected(null); setNotifications([]); setPage('Dashboard'); }); }
  const [applicationListPage,setApplicationListPage]=useState(1);
  useEffect(()=>setApplicationListPage(1),[page,search,filter,profile?.id]);
  const unread = notifications.filter(n => !n.read_at).length;
  const numberIn = (pattern: RegExp) => apps.filter(a => pattern.test(a.status)).length;
  const latestOfficeReviews = new Map<string, Row>();
  officeEvaluations.forEach(e => { if (!latestOfficeReviews.has(e.application_id)) latestOfficeReviews.set(e.application_id, e); });
  const officeCount = (statuses: string[], includeUnreviewed = false) => apps.filter(a => { const result = latestOfficeReviews.get(a.id); return result ? statuses.includes(result.status) : includeUnreviewed && !['Draft', 'Rejected'].includes(a.status); }).length;
  const stats = role === 'admin' ? [['Total Applications', apps.length], ['Pending Applications', numberIn(/Pending|Submitted|Draft/)], ['Under Review', numberIn(/Under/)], ['For Revision', numberIn(/Revision/)], ['Approved Applications', numberIn(/Approved|Released/)], ['Rejected Applications', numberIn(/Rejected/)]] : role === 'client' ? [['Total Applications', apps.length], ['Pending Applications', numberIn(/Pending|Submitted|Draft/)], ['Under Review', numberIn(/Under/)], ['For Revision', numberIn(/Revision/)], ['Approved Applications', numberIn(/Approved|Released/)]] : [[role === 'engineering' ? 'New Applications' : 'Applications for MPDC Review', officeCount([], true)], [role === 'engineering' ? 'Pending Evaluation' : 'Pending Zoning Evaluation', officeCount(['Pending'], true)], ['Under Review', officeCount(['Under Review'])], ['For Revision', officeCount(['For Revision'])], ['Completed Evaluations', officeCount(['Passed', 'Compliant'])]];
  function openDashboardCard(label: string) {
    navigate(role === 'client' ? 'My Applications' : role === 'admin' ? 'All Applications' : role === 'engineering' ? 'New Applications' : 'Assigned Applications');
    if (!/Total|Applications Assigned/.test(label)) setFilter(`Summary: ${label}`);
  }
  const visibleApps = apps.filter(a => {
    if(role==='engineering'&&page==='New Applications'&&!needsEngineeringEvaluation(a,latestOfficeReviews.get(a.id)))return false;
    if (role === 'engineering' && page === 'Approved Permits' && !['Approved','Released','Ready for Release','Paper Released'].includes(a.status)) return false;
    if (role === 'mpdc' && page === 'Dashboard' && !isCurrentMpdcAssignment(a)) return false;
    if (filter.startsWith('Summary: ')) {
      if (!matchesDashboardCard(role, filter.slice(9), a, latestOfficeReviews.get(a.id))) return false;
    }
    if (page === 'Revision Requests' && a.status !== 'For Revision' && !(role === 'engineering' && a.status === 'Resubmitted' && latestOfficeReviews.get(a.id)?.status === 'For Revision')) return false;
    if (page === 'New Applications' && role !== 'engineering' && !['Submitted','Pending Engineering Review'].includes(a.status)) return false;
    if (page === 'Download Permit' && a.status !== 'Released') return false;
    if (role === 'engineering' && page === 'New Applications') {
      if (filter !== 'Permit Type' && !filter.startsWith('Summary: ') && a.project?.permit_type !== filter) return false;
    } else if(role==='admin'&&filter==='Completed'){if(!['Approved','Released','Ready for Release','Paper Released'].includes(a.status))return false;} else if (!(role==='engineering'&&page==='Evaluation History') && filter !== 'All statuses' && !filter.startsWith('Summary: ') && a.status !== filter) return false;
    if(role==='engineering'&&page==='Evaluation History')return [a.application_number,a.reference_number].some(value=>String(value||'').toLowerCase().includes(search.trim().toLowerCase()));
    return `${displayApplicationNumber(a)} ${a.application_number || ''} ${a.reference_number} ${a.project?.project_name || ''} ${a.applicant?.full_name || ''}`.toLowerCase().includes(search.toLowerCase());
  });
  const paginateApplicationList=role==='admin'&&page!=='Dashboard';
  const applicationListPages=Math.max(1,Math.ceil(visibleApps.length/10));
  const safeApplicationListPage=Math.min(applicationListPage,applicationListPages);
  const applicationListStart=(safeApplicationListPage-1)*10;
  const applicationListRows=paginateApplicationList?visibleApps.slice(applicationListStart,applicationListStart+10):visibleApps.slice(0,page==='Dashboard'?5:1000);
  async function submitClientWithReceipt(application:Row){
    if(!db||!profile||profile.role!=='client')throw new Error('Client sign-in required.');
    const ownerId=profile.id;const version=++receiptVersion.current;receiptActive.current=false;
    await submitClientApplication(application,ownerId,{
      isCurrentOwner:()=>activeProfile.current?.id===ownerId&&activeProfile.current?.role==='client'&&receiptVersion.current===version,
      isReceiptActive:()=>receiptActive.current&&receiptVersion.current===version,
      sessionUserId:async()=>{const session=await db.auth.getSession();if(session.error)throw session.error;return session.data.session?.user.id;},
      submit:id=>rpc('submit_application',{app_id:id}),
      load:async(id,owner)=>{const result=await db.from('applications').select('*').eq('id',id).eq('applicant_id',owner).single();if(result.error)throw result.error;return result.data;},
      onReceipt:receipt=>{receiptActive.current=true;setSelected(current=>current?.id===receipt.id?{...current,...receipt}:current);setApps(current=>current.map(app=>app.id===receipt.id?{...app,...receipt}:app));setSubmissionReceipt({ownerId,application:receipt});notify('Application submitted successfully. The Engineering Office has been notified.');},
      onLoaded:async saved=>{if(!receiptActive.current||receiptVersion.current!==version)return;setSelected(current=>current?.id===saved.id?saved:current);await refresh();}
    });
  }
  async function createApplicationFromData(form:FormData,submitAfterSave=false) {
    await runTask(async () => {
      if(!profile)throw new Error('Client sign-in required.');
      if(!submitAfterSave)throw new Error('Submit the completed application to send it to Engineering.');
      const ownerId=profile.id;
      const group = (prefix: string) => Object.fromEntries([...form.entries()].filter(([k]) => k.startsWith(prefix + '.')).map(([k, v]) => {
        const field=k.slice(prefix.length+1),value=String(v).trim();
        return [field,['floors','floor_area','estimated_cost'].includes(field)?value===''?null:Number(value):value];
      }));
      const selectedType=String(form.get('project.permit_type')||permitType);
      if(selectedType!=='Building Permit'&&selectedType!=='Occupancy Permit')throw new Error('Select a permit type first.');
      if(submitAfterSave&&missingRequirementFiles(selectedType)>0)throw new Error('Upload the required supporting documents before submitting.');
      for(const [kind,files] of Object.entries(requirementFiles))assertDocumentCopyLimit(kind,files.length,selectedType);
      const applicableKinds=new Set((selectedType==='Occupancy Permit'?occupancyRequirements:[...buildingRequirements,...additionalBuildingRequirements]).flatMap(item=>item.kind?[item.kind]:[]));
      const selectedFiles=Object.entries(requirementFiles).filter(([kind])=>applicableKinds.has(kind)).flatMap(([kind,files])=>files.map((file,index)=>({kind,file,index,total:files.length})));
      const payload={applicant:group('applicant'),project:{...group('project'),permit_type:selectedType},property:group('property')};
      const resumeKey='permit-saved-application:'+ownerId+':'+selectedType;
      let applicationId=localStorage.getItem(resumeKey);
      let result=applicationId?await db!.from('applications').select('*').eq('id',applicationId).eq('applicant_id',ownerId).maybeSingle():{data:null,error:null};
      if(result.error)throw result.error;
      if(!result.data){
        localStorage.removeItem(resumeKey);
        const id=await rpc('create_application',{payload});applicationId=typeof id==='string'?id:id?.id;
        if(!applicationId)throw new Error('The application could not be created. Please try again.');
        localStorage.setItem(resumeKey,applicationId);
        result=await db!.from('applications').select('*').eq('id',applicationId).eq('applicant_id',ownerId).maybeSingle();
      }
      if(result.error)throw result.error;
      if(!result.data)throw new Error('The application was created but could not be loaded. Please refresh My Applications before trying again.');
      const saved=result.data;
      const clearDraft=async()=>{for(const kind of applicableKinds)await saveRequirementFiles(ownerId,kind,[]);if(draftOwner.current!==ownerId)return;setRequirementFiles(current=>Object.fromEntries(Object.entries(current).filter(([kind])=>!applicableKinds.has(kind))));clearSavedFormDraft(selectedType);};
      if(saved.status==='Draft')throw new Error('This application was saved with the old Draft workflow. Start a new application to send it to Engineering.');
      for(const section of ['applicant','project','property'] as const){if(Object.entries(payload[section]).some(([key,value])=>String(saved[section]?.[key]??'')!==String(value??'')))throw new Error('This application was already saved. Open it in My Applications to continue without creating another application.');}
      if(!saved.submitted_at){await refresh();setPermitType(null);setRequirementsType(null);setPage('My Applications');setDetailTab('Documents');await loadDetail(saved);}
      if(selectedFiles.length){
        const uploaded=await db!.from('document_versions').select('kind,file_name,file_size').eq('application_id',saved.id);
        if(uploaded.error)throw uploaded.error;
        const present=new Set((uploaded.data||[]).map(item=>`${item.kind}|${item.file_name}|${item.file_size}`));
        for(const {kind,file,index,total} of selectedFiles){
          const pictureType=`Copy ${index+1} of ${total}`;
          if(present.has(`${kind}|${pictureType} - ${file.name}|${file.size}`))continue;
          let uploaded=false,lastNetworkError:unknown;
          for(let attempt=0;attempt<3&&!uploaded;attempt++){
            const session=await db!.auth.refreshSession();
            if(session.error||!session.data.session)throw new Error(`Application created, but your session expired before ${file.name} uploaded. Your selected pictures remain saved in this browser. Sign in again to continue.`);
            const uploadData=new FormData();uploadData.set('app_id',saved.id);uploadData.set('kind',kind);uploadData.set('picture_type',pictureType);uploadData.set('file',file);
            const controller=new AbortController(),timeout=window.setTimeout(()=>controller.abort(),120000);
            try{
              const response=await fetch('/api/documents',{method:'POST',headers:{Authorization:`Bearer ${session.data.session.access_token}`},body:uploadData,signal:controller.signal});
              const uploadedFile=await response.json().catch(()=>({}));
              if(!response.ok)throw new Error(uploadedFile.error||`Application created, but ${file.name} could not upload. Your selected pictures remain saved in this browser.`);
              uploaded=true;
            }catch(error){
              if(error instanceof TypeError||error instanceof DOMException&&error.name==='AbortError'){
                lastNetworkError=error;
                if(attempt<2)await new Promise(resolve=>window.setTimeout(resolve,700*(attempt+1)));
              }else throw error;
            }finally{window.clearTimeout(timeout);}
          }
          if(!uploaded)throw new Error(`The connection was interrupted while uploading ${file.name}. Your application is saved and your selected pictures remain in this browser. Tap submit again to resume the upload.`);
        }
        await loadDetail(saved);
      }
      await submitClientWithReceipt(saved);
      await clearDraft();
    });
  }
  async function chooseRequirementFile(kind:string,files:File[],added:File[]=[]){
    const ownerId=profile?.id;
    if(!ownerId)throw new Error('Client sign-in required.');
    assertDocumentCopyLimit(kind,files.length);
    for(const file of files){uploadFormat(file.name,file.type);if(file.size>20*1024*1024)throw new Error('Each file must be 20 MB or smaller.');}
    const optimized=await Promise.all(files.map(async file=>{
      if(file.size<700*1024)return file;
      try{
        const bitmap=await createImageBitmap(file),scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));
        const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
        const context=canvas.getContext('2d');if(!context){bitmap.close();return file;}
        context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
        const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',0.88));
        return blob&&blob.size<file.size?new File([blob],file.name.replace(/\.[^.]+$/,'.webp'),{type:'image/webp',lastModified:file.lastModified}):file;
      }catch{return file;}
    }));
    const newFiles=optimized.slice(Math.max(0,optimized.length-added.length));
    for(const file of newFiles){
      const session=await db!.auth.refreshSession();
      if(session.error||!session.data.session)throw new Error('Sign in again to check this picture.');
      const data=new FormData();data.set('file',file);data.set('kind',kind);
      let response:Response;
      try{response=await fetch('/api/documents/scan',{method:'POST',headers:{Authorization:`Bearer ${session.data.session.access_token}`},body:data});}
      catch{throw new Error(`Could not check ${file.name}. Check your internet connection and try again.`);}
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error||`Could not check ${file.name}.`);
      const scan=result.scan as {status?:string;summary?:string;architecturalPlan?:string}|undefined;
      if(scan?.status==='not_configured')throw new Error('AI scan is not configured. Please contact the administrator before uploading.');
      if(scan?.status==='error')throw new Error(`We couldn't verify ${file.name}. Make sure it is readable and try again. If the error continues, contact the office.`);
      if(kind==='Building Plans (Architectural/Civil)'&&scan?.architecturalPlan==='not_architectural')throw new Error(`${file.name} does not appear to be an architectural or civil plan. Choose a clear picture of the plan drawing.`);
      if(kind==='Building Plans (Architectural/Civil)'&&scan?.architecturalPlan!=='architectural')throw new Error(`We couldn't confirm that ${file.name} is an architectural or civil plan. Choose a clearer picture of the plan drawing.`);
      if(scan?.status==='not_found')throw new Error(`Document not sealed: ${file.name} has no visible seal or official stamp. Upload a clear photo of the properly sealed document.`);
      if(scan?.status==='unclear')throw new Error(`Seal/stamp not clear: retake ${file.name} so the required seal or stamp is easy to see.`);
      if(scan?.status!=='found')throw new Error(`We couldn't verify the seal/stamp on ${file.name}. Make sure it is visible and try a clearer photo. If the error continues, contact the office.`);
    }
    try{
      if(requirementsType)rememberApplicationStage(requirementsType,'requirements');
      await saveRequirementFiles(ownerId,kind,optimized);
      if(draftOwner.current===ownerId)setRequirementFiles(current=>({...current,[kind]:optimized}));
    }catch{
      if(draftOwner.current===ownerId)setRequirementFiles(current=>({...current,[kind]:optimized}));
      setError('Pictures optimized and selected for this application, but could not be saved for later in Chrome. Keep this page open until you submit.');
    }
  }
  function missingRequirementFiles(type:'Building Permit'|'Occupancy Permit'){const required=type==='Occupancy Permit'?occupancyRequirements:buildingRequirements;return required.filter(item=>!item.optional&&item.kind&&(requirementFiles[item.kind]?.length||0)<(Number(item.copies.match(/^\d+/)?.[0])||1)).length;}
  async function upload(e: FormEvent<HTMLFormElement>, kindOverride?: string) {
    e.preventDefault(); if (!selected) return;
    const uploadElement = e.currentTarget; const form = new FormData(uploadElement); form.set('app_id', selected.id); if (kindOverride) form.set('kind', kindOverride);
    const file = form.get('file') as File;
    try { if (!(file instanceof File) || file.size === 0) throw new Error('Choose a file to upload.'); uploadFormat(file.name,file.type,kindOverride === 'permit'); } catch(error) { fail(error); return; }
    if (file.size > 20 * 1024 * 1024) { fail(new Error('The file must be 20 MB or smaller.')); return; }
    await runTask(async () => { setProgress(0); try { const uploaded = await new Promise<Row>((resolve, reject) => { const xhr = new XMLHttpRequest(); xhr.open('POST', '/api/documents'); xhr.timeout = 120000; xhr.ontimeout = () => reject(new Error('The upload timed out. Please try again.')); xhr.upload.onprogress = ev => { if (ev.lengthComputable) setProgress(Math.round(ev.loaded / ev.total * 100)); }; xhr.onload = () => { let result: Row = {}; try { result = JSON.parse(xhr.responseText); } catch {} if (xhr.status >= 200 && xhr.status < 300) resolve(result); else reject(new Error(result.error || 'Upload failed. Please try again.')); }; xhr.onerror = () => reject(new Error('The upload could not reach the server.')); void db!.auth.refreshSession().then(({ data, error }) => { if (error) { reject(error); return; } if (!data.session) { reject(new Error('Your session has expired. Sign in again to upload documents.')); return; } xhr.setRequestHeader('Authorization', `Bearer ${data.session.access_token}`); xhr.send(form); }).catch(reject); });
      if (uploaded.document && kindOverride !== 'permit') {
        setDetail(current => ({...current, document_versions: [uploaded.document, ...(current.document_versions || []).filter(document => document.id !== uploaded.id)]}));
      }
      uploadElement.reset();
      uploadElement.querySelector('.document-file-input')?.classList.remove('has-file');
      await loadDetail(selected);
      notify(`Uploaded: ${file.name}`);
      requestAnimationFrame(() => document.getElementById(`document-${uploaded.id}`)?.scrollIntoView({behavior:'smooth',block:'center'})); } finally { setProgress(null); } });
  }
  async function openDocument(id: string, permit = false) {
    await runTask(async () => {
      const url=await documentPreviewUrl(id,permit);
      setPreviewDocumentId(permit?null:id);setPreview(url);
    });
  }
  function requestConfirmation(title: string, description: string, task: () => Promise<void>) { setConfirm({ title, description, run: task }); }
  const notice = <>{error && <div className="notice error" role="alert">{error}</div>}{success && <div className="notice success-notice" role="status"><strong>{success.split('\n')[0]}</strong>{success.includes('\n')&&<p className="sms-status-note"><strong>SMS notification:</strong> {success.split('\n').slice(1).join(' ' )}</p>}</div>}</>;
  if(sessionRestoreFailed&&!profile&&!loading)return <div className="loading" style={{minHeight:'100vh',display:'flex',flexDirection:'column',gap:16}}><p role="alert">Unable to reconnect to your permit portal. Check your internet connection and try again.</p><button className="btn primary" onClick={()=>{setLoading(true);void refresh();}}>Retry connection</button></div>;
  if (loading) return <div className="loading" style={{ minHeight: '100vh' }}><LoaderCircle className="spin" size={20} /> Connecting to your permit portal…</div>;
  if (!profile) return <div className={`auth-page ${authMode === 'register' ? 'auth-register' : authMode === 'home' ? 'auth-home' : authMode === 'login' ? 'auth-login' : ''}`}><section className="auth-story"><header className="homepage-header"><Brand/><nav aria-label="Main navigation">{(['home','register','login'] as const).map(mode=><button key={mode} type="button" aria-current={authMode===mode?'page':undefined} className={authMode===mode?'active':''} onClick={()=>{setAuthMode(mode);setSignupPhone('');setSignupPending(null);setError('');setSuccess('');}}>{mode==='home'?'Home':mode==='login'?'Login':'Register'}</button>)}</nav></header><div className="eyebrow">Municipality of Magallanes, Agusan del Norte</div><h1>Better communities.<br /><span>Built together.</span></h1><p>A simpler, more transparent way to apply for and manage your building permit.</p><div className="auth-points"><div><FileCheck2 /> Submit your application online</div><div><Activity /> Follow every step of your application</div><div><ShieldCheck /> Keep your documents secure</div></div><footer><span>ONLINE BUILDING PERMIT MANAGEMENT SYSTEM</span><span>Municipality of Magallanes, Agusan del Norte</span></footer></section><section className="auth-form-side"><div className="auth-form">{authMode === 'reset' && <div className="eyebrow">YOUR MUNICIPAL SERVICES, CONNECTED</div>}{authMode!=='reset'&&<><h2>{authMode === 'register' ? 'Create your account' : 'Welcome back'}</h2><p>{authMode === 'register' ? 'Register to start your building permit application.' : 'Sign in to your account to continue to the permit portal.'}</p></>}{!isConfigured && <div className="notice error">Supabase setup is required. Add your project URL and publishable key to the environment, then apply the included database migrations.</div>}{notice}{authMode === 'reset' ? <PhoneRecovery onComplete={()=>{setAuthMode('login');setError('');notify('Password reset successfully. Sign in with your new password.');}} onBack={()=>{setAuthMode('login');setError('');setSuccess('');}} /> : signupPhone ? <PhoneSignupVerification phone={signupPhone} registration={signupPending!.details} initialChallenge={signupPending!.challengeId} onCancel={()=>{setSignupPhone('');setSignupPending(null);setError('');setSuccess('');}} onVerified={()=>{setSignupPhone('');setSignupPending(null);setAuthMode('login');setRegistrationStep(1);notify('Mobile number verified. Account created. You can now sign in.');}} /> : <form onSubmit={authenticate} noValidate={authMode === 'register' && registrationStep === 1}>{authMode === 'register' && <div className="registration-progress" role="status">Step {registrationStep} of 2 - {registrationStep === 1 ? 'Personal details' : 'Account details'}</div>}{authMode === 'register' && <div data-registration-personal hidden={registrationStep !== 1}><div className="registration-names"><NameInput label="First name" name="first_name" /><NameInput label="Middle name" name="middle_name" optional /><NameInput label="Last name" name="last_name" /></div><Field label="Contact number" name="contact_number" type="tel" /></div>}<div hidden={authMode === 'register' && registrationStep !== 2}>{authMode === 'register' ? <LoginEmailInput key="register-username" registration /> : <LoginEmailInput key="login-username" />}<>{authMode === 'login' ? <label className="field"><span>Password <span className="required-marker" aria-hidden="true">*</span></span><PasswordInput name="password" autoComplete="current-password" validateLogin serverError={loginPasswordError} onEdit={() => setLoginPasswordError('')} /></label> : <Field label="Password" name="password" type="password" />}{authMode === 'register' ? <><Field label="Confirm password" name="confirm" type="password" /></> : <div style={{ textAlign: 'right', margin: '-4px 0 17px' }}><button className="link-button" type="button" style={{ fontSize: 11 }} onClick={() => { setAuthMode('reset'); setError(''); }}>Forgot password?</button></div>}</></div><div className="auth-submit-actions">{authMode === 'register' && registrationStep === 2 && <button type="button" className="btn registration-back" onClick={() => {setRegistrationStep(1);setError('');}}>Back</button>}<button disabled={busy || !isConfigured} className="btn primary">{busy ? <LoaderCircle className="spin" /> : null}{authMode === 'register' ? registrationStep === 1 ? 'Next' : 'Send verification code' : 'Login'}</button></div></form>}<div className="auth-switch">{authMode === 'login' ? 'New to the portal? ' : 'Already have an account? '}<button className="link-button" onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setSignupPhone(''); setError(''); setSuccess(''); }}>{authMode === 'login' ? 'Create an account' : 'Sign in'}</button></div></div></section></div>;

  const uploadForm = (kind?: string) => <form className="upload-area" onSubmit={e => void upload(e, kind)}>{notice}<strong style={{ fontSize: 12 }}>{kind === 'permit' ? 'Upload the official permit PDF' : kind === 'payment_proof' ? 'Submit proof of payment' : 'Upload a document picture'}</strong><p>{kind === 'permit' ? 'PDF only' : 'Pictures only: JPG, PNG or WebP'} · Maximum 20 MB per file. Signatures and seals must be visible. Each replacement creates a new document version.</p>{!kind && <label className="field">Document type<select name="kind" required>{supportingDocumentKinds(selected?.project?.permit_type).map(d => <option key={d}>{d}</option>)}</select></label>}{selected?.status === 'For Revision' && kind !== 'permit' && kind !== 'payment_proof' && <label className="field" style={{ marginTop: 12 }}>Responding to revision<select name="revision_id" required>{(detail.revision_requests || []).filter(r => !r.resolved_at).map(r => <option key={r.id} value={r.id}>{r.office}: {r.instructions}</option>)}</select></label>}<label className="field" style={{ marginTop: 13 }}><span>{kind === 'permit' ? 'Select PDF' : 'Select picture'}{kind !== 'permit' && <small className="picture-formats">(JPG, JPEG, PNG, WebP)</small>}</span>{kind === 'permit' ? <input type="file" name="file" required accept="application/pdf,.pdf" className="document-file-input" /> : <PictureFileInput/>}</label><button className="btn primary" style={{ marginTop: 12 }} disabled={busy}><Upload />{progress !== null ? `Uploading ${progress}%` : 'Upload document'}</button>{progress !== null && <div className="progress" role="progressbar" aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>}</form>;
  const applicationTable = <Panel title={page === 'Dashboard' ? 'Recent applications' : page} subtitle={role === 'client' ? 'Your applications, all in one place.' : role === 'mpdc' && page === 'Zoning & Land Use Evaluation' ? 'Review zoning, land use and locational compliance. Select View to open the evaluation.' : 'Review and manage applications within your office.'} action={page === 'Dashboard' ? <button className="link-button" style={{ fontSize: 10 }} onClick={() => navigate(role === 'client' ? 'My Applications' : 'Assigned Applications')}>View all applications <ArrowUpRight size={12} style={{ display: 'inline' }} /></button> : undefined}><div className="toolbar"><label className="search"><Search /><input aria-label="Search applications" placeholder="Search reference or applicant…" value={search} onChange={e => setSearch(e.target.value)} /></label><select className="filter" aria-label="Filter applications by status" value={filter} onChange={e => setFilter(e.target.value)}><option>All statuses</option>{role==='admin'&&<option>Completed</option>}{filter.startsWith('Summary: ') && <option value={filter}>{filter.slice(9)}</option>}{[...new Set(apps.map(a => a.status))].map(s => <option key={s}>{s}</option>)}</select>{['admin','engineering','mpdc'].includes(role)&&<button type="button" className="btn small" onClick={()=>{setSearch('');setFilter('All statuses');}}>Clear Filters</button>}</div>{visibleApps.length ? <><div className="table-wrap"><table><thead><tr><th>Application reference</th>{role!=='client'&&<th>Applicants</th>}<th>Date submitted</th><th>Status</th><th>Current office</th><th className={role === 'client' && page === 'My Applications' ? 'client-application-actions-cell' : undefined}><span className="eng-sr-only">Actions</span></th></tr></thead><tbody>{applicationListRows.map(a => <tr key={a.id}><td><span className="reference">{a.reference_number}</span><small>{a.project?.construction_type}</small></td>{role!=='client'&&<td><strong>{a.applicant?.full_name || [a.applicant?.first_name,a.applicant?.middle_name,a.applicant?.last_name].filter(Boolean).join(' ') || 'Applicant not provided'}</strong></td>}<td>{a.submitted_at ? new Date(a.submitted_at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not submitted'}</td><td><Badge>{a.status}</Badge></td><td>{a.current_office || 'Client'}</td><td className={role === 'client' && page === 'My Applications' ? 'client-application-actions-cell' : undefined}><div className={role === 'client' && page === 'My Applications' ? 'client-application-actions' : undefined}><button className="btn small" disabled={busy} onClick={() => { setDetailTab(role === 'client' && (page === 'My Applications' || page === 'Dashboard') ? 'Overview' : ['Upload Documents', 'Uploaded Documents', 'Document Verification'].includes(page) ? 'Documents' : /Payment/.test(page) ? 'Payments' : /Evaluation|Compliance|Verification/.test(page) ? 'Evaluation' : /Revision/.test(page) ? 'Revisions' : /Permit/.test(page) ? 'Permit' : 'Overview'); void loadDetail(a).then(() => {if(role!=='admin')requestAnimationFrame(() => document.getElementById('application-detail-start')?.scrollIntoView({block:'start'}));}); }}>View <ChevronRight size={12} /></button></div></td></tr>)}</tbody></table></div><div className="table-footer">{paginateApplicationList?<><span>Showing {applicationListStart+1}–{Math.min(applicationListStart+10,visibleApps.length)} of {visibleApps.length} applications</span><nav aria-label="Application pages" style={{display:'flex',alignItems:'center',gap:12}}><button type="button" className="btn small" disabled={safeApplicationListPage===1} onClick={()=>setApplicationListPage(safeApplicationListPage-1)}>Previous</button><span>Page {safeApplicationListPage} of {applicationListPages}</span><button type="button" className="btn small" disabled={safeApplicationListPage===applicationListPages} onClick={()=>setApplicationListPage(safeApplicationListPage+1)}>Next</button></nav></>:<><span>{page === 'Dashboard' ? `Showing ${Math.min(visibleApps.length, 5)} of` : 'Showing'} {visibleApps.length} application{visibleApps.length !== 1 && 's'}</span><span>Updated from Supabase</span></>}</div></> : <Empty title={search || filter !== 'All statuses' ? 'No matching applications' : 'No applications yet'} description={role === 'client' ? 'Start your first application and submit the required details and documents to Engineering.' : 'Applications will appear here when they are submitted or routed to your office.'}>{role === 'client' && <button className="btn primary" onClick={() => navigate('Apply for Building Permit')}><Plus />Start an application</button>}</Empty>}</Panel>;

  const clientDetailsPopup = role === 'client' && ['Dashboard','My Applications'].includes(page);
  const revisionApplicationView=page==='Revision Application'&&['admin','engineering','mpdc'].includes(role);
  const engineeringHistoryView = revisionApplicationView||(['engineering','mpdc'].includes(role)&&page==='Evaluation History');
  const engineeringDetailsPopup = role==='admin'||revisionApplicationView||role === 'engineering' && ['New Applications','Assigned Applications','Revision Application','Evaluation History'].includes(page);
  const visitedOffices = applicationOffices(detail.application_status_history || [],selected?.current_office);
  const mpdcEvaluationPopup = role === 'mpdc' && ['Revision Application','Zoning & Land Use Evaluation','Evaluation History'].includes(page);
  const qrApplication=role==='client'?(page==='Dashboard'?apps.find(application=>application.id===qrApplicationId&&application.applicant_id===profile?.id):selected?.id===qrApplicationId?selected:undefined):undefined;
  const revisionReady=revisionUploadsComplete(detail.revision_requests||[],detail.document_versions||[],selected?.project?.permit_type)&&!Object.values(revisionUploadsBusy).some(Boolean);
  const revisionDraft=documentRevisionComments(revisionReasons);
  const canReviseDocument=Boolean(selected&&!engineeringHistoryView&&['engineering','mpdc'].includes(role)&&!['Draft','Approved','Released','Rejected','For Mayor Review','Ready for Release','Paper Released'].includes(selected.status)&&!(detail.revision_requests||[]).some(item=>!item.resolved_at)&&((role==='engineering'&&selected.engineering_routed&&['Submitted','Pending Engineering Review','Under Engineering Evaluation','Resubmitted','For Revision'].includes(selected.status)&&latestOfficeReviews.get(selected.id)?.status!=='Passed')||(role==='mpdc'&&selected.mpdc_routed&&['Pending MPDC Evaluation','Under MPDC Evaluation','Resubmitted','For Revision','For Assessment'].includes(selected.status))));
  function reviseDocument(document:Row){if(!canReviseDocument||!selected||!profile||!canViewDocumentKind(role,document.kind))return;setPreview(null);setDocumentRevisionTarget({applicationId:selected.id,reviewerId:profile.id,document});}
  function confirmDocumentRevision(reason:string){
    if(!documentRevisionTarget||!canReviseDocument||!selected||!profile||documentRevisionTarget.applicationId!==selected.id||documentRevisionTarget.reviewerId!==profile.id)return;
    const document=documentRevisionTarget.document;
    setRevisionReasons(current=>addDocumentRevisionReason(current,{id:document.id,kind:document.kind,file_name:document.file_name},reason));
    setDocumentRevisionTarget(null);setDetailTab('Overview');setError('');
    requestAnimationFrame(()=>document.querySelector('.application-details-dialog .engineering-status-update, .application-details-dialog .mpdc-evaluation-form>.form-grid')?.scrollIntoView({block:'center'}));
  }
  const detailContent = selected && <div className={['engineering','mpdc','admin'].includes(role)?'compact-office-details':undefined}><div id="application-detail-start" className="heading-row"><div>{<button className="link-button" style={{ fontSize: 10, marginBottom: 12 }} onClick={() => setSelected(null)}>← Back to applications</button>}<h1>{selected.reference_number}</h1>{role !== 'engineering' && <p>{role!=='client'&&<>{selected.project?.project_name} <span style={{ margin: '0 8px' }}>·</span> </>}{selected.applicant?.full_name}</p>}</div><div className="client-detail-header-actions"><Badge>{selected.status}</Badge></div></div><div className="tabs">{['Overview', 'Documents', 'Evaluation', 'Revisions','Payments'].filter(t => (role !== 'engineering' || !['Documents', 'Evaluation', 'Revisions'].includes(t)) && (role !== 'mpdc' || !['Documents','Evaluation','Revisions'].includes(t)) && (!(engineeringHistoryView || (role==='engineering'&&page==='Approved Permits')) || t==='Overview') && (role !== 'client' || ['Overview','Documents','Payments'].includes(t)) && (role!=='admin'||!['Evaluation','Revisions','Payments','Permit'].includes(t))).map(t => <button className={`tab ${detailTab === t ? 'active' : ''}`} key={t} onClick={() => setDetailTab(t)}>{role==='client'&&t==='Payments'?'Payment Information':t}</button>)}</div>{((role === 'engineering' && !engineeringHistoryView) || detailTab === 'Overview') && <div key={selected.id + '-Overview'} hidden={detailTab !== 'Overview'} className="application-detail-tab"><div className="application-overview"><div className={(['engineering','mpdc','admin'].includes(role)||revisionApplicationView) ? 'overview-document-actions' : undefined}>{role === 'client' ? <SavedPermitOverview application={selected}/> : (role === 'engineering' || role === 'admin' || role === 'mpdc') ? <Panel title="Application form" subtitle="View the completed permit form."><div className="panel-body"><button type="button" className="btn primary" onClick={()=>setEngineeringFormId(selected.id)}><FileText size={16}/>View Form</button></div></Panel> : <SavedPermitOverview application={selected}/>}    {(['admin','engineering','mpdc'].includes(role)||revisionApplicationView) && <Panel title="Supporting documents" subtitle="View the supporting documents uploaded by the client."><div className="panel-body"><button type="button" className="btn primary" onClick={()=>setDetailTab('Documents')}><FileCheck2 size={16}/>View Documents</button></div></Panel>}</div>{role==='admin'&&<Panel title="Evaluation and Revision" subtitle="Recorded office evaluations and revision instructions."><div className="panel-body">{(detail.evaluations||[]).map(item=><article className="notification" key={item.id}><div><strong>{item.office==='engineering'?'Engineering Office':'MPDC'} <Badge>{item.status}</Badge></strong><p style={{whiteSpace:'pre-wrap'}}>{item.comments}</p><small>{date(item.created_at)}</small></div></article>)}{(detail.revision_requests||[]).map(item=><article className="notification" key={item.id}><div><strong>{item.office==='engineering'?'Engineering Office':'MPDC'} - {item.resolved_at?'Revision confirmed':'Revision requested'}</strong><p style={{whiteSpace:'pre-wrap'}}>{item.instructions}</p></div></article>)}{!detail.evaluations?.length&&!detail.revision_requests?.length&&<p>No evaluations or revisions recorded.</p>}</div></Panel>}{engineeringHistoryView&&<Panel title="Offices" subtitle="Current office first, followed by other offices from newest to oldest recorded transfer."><div className="panel-body">{visitedOffices.length?<div className="table-wrap"><table><thead><tr><th>Office</th><th>Latest recorded status</th><th>Recorded</th></tr></thead><tbody>{visitedOffices.map(office=><tr key={office.office}><td>{office.office}</td><td>{office.status}</td><td>{office.created_at?date(office.created_at):'Not recorded'}</td></tr>)}</tbody></table></div>:<p>No office transfers recorded yet.</p>}</div></Panel>}{!engineeringHistoryView && role === 'engineering' && selected.engineering_routed && ['Submitted','Pending Engineering Review','Under Engineering Evaluation','Resubmitted','For Revision'].includes(selected.status) && latestOfficeReviews.get(selected.id)?.status !== 'Passed' && <EngineeringStatusUpdate key={`${selected.id}:${selected.updated_at}:${revisionDraft}`} revisionDraft={revisionDraft} reference={selected.reference_number} status={selected.status} busy={busy} blocked={(detail.revision_requests || []).some(revision => revision.office === 'engineering' && !revision.resolved_at)} onSave={(status,remarks,comments) => { try {  const change=engineeringStatusAction(status,remarks,comments);
  if(status==='Forwarded to MPDC')requestConfirmation('Pass technical review and forward to MPDC?', 'Confirm that the application form and supporting documents have passed engineering review. MPDC will receive the application for evaluation.', () => workflow(change.action,change.payload));
  else void runTask(() => workflow(change.action,change.payload));
 }catch(error){fail(error);}
}}/>}{(!engineeringHistoryView && role === 'engineering' && selected.engineering_routed && ['For Mayor Review','Ready for Release'].includes(selected.status)) && <Panel title={selected.status === 'For Mayor Review' ? 'Receive signed papers from Mayor’s Office' : 'Release physical papers'} subtitle={selected.status === 'For Mayor Review' ? 'Record the return only after the Mayor’s Office has completed the actual review and signing.' : 'The signed papers have been returned to Engineering and are ready for collection.'}><div className="panel-body"><form onSubmit={event => {
 event.preventDefault();
 const remarks = String(new FormData(event.currentTarget).get('remarks') || '').trim();
 if (remarks.length < 5) {fail(new Error('Provide handover remarks.'));return;}
 const returning = selected.status === 'For Mayor Review';
 requestConfirmation(returning ? 'Confirm signed papers received from Mayor’s Office?' : 'Confirm physical papers released?', returning ? 'Confirm that the actual papers have been reviewed and signed at the Mayor’s Office and returned to Engineering.' : 'Confirm the actual signed papers have been handed to the recipient. Record the recipient and release reference in the remarks.', async () => {
  try {await rpc('paper_handover',{app_id:selected.id,action:returning ? 'return_from_mayor' : 'release_paper',remarks});}
  catch(error) {if ((error as Row)?.code === 'PGRST202') throw new Error('Paper handover needs database updates 005 and 006.');throw error;}
  const result = await db!.from('applications').select('*').eq('id',selected.id).single();if(result.error)throw result.error;
  await refresh();await loadDetail(result.data);
  notify(returning ? 'Signed papers returned to Engineering. Ready for release.' : 'Physical papers marked as released.');
 });
}}><Field label={selected.status === 'For Mayor Review' ? 'Signed paper return remarks / reference' : 'Recipient and release reference'} name="remarks" type="textarea"/><div className="form-actions"><button type="submit" className="btn primary" disabled={busy}><Send/>{selected.status === 'For Mayor Review' ? 'Received from Mayor’s Office — Ready for Release' : 'Confirm paper released'}</button></div></form></div></Panel>}{role!=='admin' && page !== 'Revision Application' && !engineeringHistoryView && !(role === 'engineering' && ['New Applications','Assigned Applications','Approved Permits'].includes(page)) && role !== 'mpdc' && !['client'].includes(role) && <Panel title={role==='client'?'Submit application':'Application journey'} subtitle={role==='client'?'Complete your application and upload supporting documents before submitting.':`Currently with: ${selected.current_office || 'Client'}`}><div className="panel-body">{role!=='client'&&<div className="timeline">{(detail.application_status_history || []).map(h => <div className="timeline-item" key={h.id}><strong>{h.status}</strong><small>{date(h.created_at)} · {h.office || h.responsible_office || 'System'}</small>{h.remarks && <p>{h.remarks}</p>}</div>)}</div>}{selected.status === 'Draft' && role === 'client' && !(detail.document_versions || []).some(document => !['payment_proof','permit'].includes(document.kind)) && <div className="notice"><p>Upload at least one supporting document picture before submitting your application.</p><button type="button" className="btn primary" style={{marginTop:12}} onClick={() => {setDetailTab('Documents');setError('');}}>Upload supporting documents</button></div>}{selected.status === 'Draft' && role === 'client' && <button className="btn primary" disabled={busy || !(detail.document_versions || []).some(document => !['payment_proof','permit'].includes(document.kind))} onClick={() => requestConfirmation('Submit application?', 'Your application and uploaded documents will be sent directly to the Engineering Office. Make sure all information is correct.', async () => { await submitClientWithReceipt(selected); })}><Send />Submit application</button>}</div></Panel>}</div></div>}{((role === 'engineering' && !engineeringHistoryView) || detailTab === 'Documents') && <div key={selected.id + '-Documents'} hidden={detailTab !== 'Documents'} className="application-detail-tab">{role === 'client' ? <><ClientReviewDocuments revisionOnly={selected.status==='For Revision'} permitType={selected.project?.permit_type} documents={supportingDocuments} records={detail.application_documents||[]} revisions={detail.revision_requests||[]} evaluations={detail.evaluations||[]} busy={busy} canUpload={selected.status==='Draft'} onPreview={id=>void openDocument(id)} renderUpload={kind=>selected.status==='For Revision'?<RevisionPictureUpload onPreview={id=>void openDocument(id)} documents={detail.document_versions||[]} applicationId={selected.id} kind={kind} permitType={selected.project?.permit_type} revisions={detail.revision_requests||[]} onBusyChange={uploading=>setRevisionUploadsBusy(current=>({...current,[kind]:uploading}))} onUploaded={()=>loadDetail(selected)}/>:uploadForm(kind)}/>{selected.status==='Draft'&&<div className="panel-body client-document-actions"><button type="button" className="btn primary" disabled={busy||!(detail.document_versions||[]).some(document=>!['payment_proof','permit'].includes(document.kind))} onClick={()=>requestConfirmation('Submit application?','Your application and uploaded documents will be sent directly to the Engineering Office.',async()=>{await submitClientWithReceipt(selected);})}><Send/>Submit application</button></div>}</> : <Panel title={role==='engineering'?'Technical documents':role==='mpdc'?'Zoning and land-use documents':'Application documents'} subtitle={role==='engineering'||role==='mpdc'?'Only documents assigned to your office are shown.':'Supporting documents and preserved version history.'} action={['engineering','mpdc'].includes(role) ? <button type="button" className="btn" onClick={()=>setDetailTab('Overview')}>Back to Overview</button> : undefined}><div className="panel-body">{officeDocumentGroups.length?officeDocumentGroups.map(group=>{return <div className="document" key={group.kind}><FileCheck2/><div><strong>{group.kind}</strong><small>{group.files.length?`${group.files.length} ${group.files.length===1?'copy':'copies'} uploaded`:'Not uploaded yet'}</small>{group.files.length>0&&<small>{documentSealScanLabel(group.files[0]?.seal_scan_status)}</small>}</div><Badge>{group.files.length?(group.verified?'Verified':'Pending verification'):'Not uploaded'}</Badge><DocumentActions label={group.kind} busy={busy}><button type="button" className="btn small" disabled={busy||!group.files.length} onClick={()=>setDocumentGroupKind(group.kind)}>View Documents <ArrowUpRight/></button>{canReviseDocument&&<button type="button" className="btn small" disabled={busy} onClick={()=>reviseDocument(group.files[0]||group.records[0])}>Revise Document</button>}</DocumentActions></div>;}):<Empty title="No documents available" description="No uploaded documents are assigned to your office for this application."/>}</div></Panel>}</div>}{((role === 'engineering' && !engineeringHistoryView) || detailTab === 'Evaluation' || (!engineeringHistoryView && role === 'mpdc' && detailTab === 'Overview')) && <div key={selected.id + '-Evaluation'} hidden={role === 'mpdc' ? detailTab !== 'Overview' : detailTab !== 'Evaluation'} className="application-detail-tab evaluation-detail-tab"><Panel title={role === 'mpdc' ? 'Zoning and land-use evaluation' : 'Technical evaluation'} subtitle="Evaluation records are preserved for accountability."><div className={role==='mpdc'?'panel-body mpdc-evaluation-layout':'panel-body'}><div className={role==='mpdc'?'mpdc-evaluation-records':undefined} aria-label={role==='mpdc'?'Saved office evaluation results':undefined}>{(detail.evaluations || []).map(ev => <div className="notification" key={ev.id}><ClipboardCheck /><div><strong>{ev.office} <Badge>{ev.status}</Badge></strong><p>{ev.comments}</p><small>{date(ev.created_at)}</small></div></div>)}{!detail.evaluations?.length && <Empty title="No evaluations recorded" description="Completed reviews and observations will appear here." />}</div>{['engineering', 'mpdc'].includes(role) && !['Draft', 'Approved', 'Released', 'Rejected', 'For Mayor Review', 'Ready for Release', 'Paper Released'].includes(selected.status) && (role==='mpdc'?<MpdcEvaluationForm key={selected.id+revisionDraft} revisionDraft={revisionDraft} busy={busy} onSave={form=>void runTask(()=>saveMpdcEvaluation(form))}/>:<form onSubmit={event=>{event.preventDefault();const form=new FormData(event.currentTarget);void runTask(()=>['For Compliance','Revision'].includes(String(form.get('status')))?workflow('request_revision',{instructions:form.get('comments')}):workflow('evaluate',{status:form.get('status'),comments:form.get('comments')}));}}><div className="form-grid" style={{marginTop:20}}><Field label="Evaluation result" name="status" options={['Pending','Under Review','For Compliance','Passed','Not Compliant']}/><Field label="Observations and comments" name="comments" type="textarea"/></div><div className="form-actions"><button className="btn primary" disabled={busy}><Check/>Save evaluation</button></div></form>)}</div></Panel></div>}{((role === 'engineering' && !engineeringHistoryView) || detailTab === 'Revisions') && <div key={selected.id + '-Revisions'} hidden={detailTab !== 'Revisions'} className="application-detail-tab"><Panel title="Revision requests" subtitle="Review instructions and resubmit corrected documents."><div className="panel-body">{(detail.revision_requests || []).map(r => <div className="notification" key={r.id}><MessageSquareText /><div><strong>{r.office} · {r.resolved_at ? 'Resolved' : 'Revision requested'}</strong><p>{r.instructions}</p><small>{date(r.created_at)}{r.resubmitted_at && ` · Resubmitted ${date(r.resubmitted_at)}`}</small></div></div>)}{!detail.revision_requests?.length && <Empty title="No revision requests" description="Any corrections requested by a reviewing office will appear here." />}{['engineering', 'mpdc'].includes(role) && !['Approved', 'Released', 'Rejected', 'For Mayor Review', 'Ready for Release', 'Paper Released'].includes(selected.status) && <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); void runTask(() => workflow('request_revision', { instructions: f.get('instructions') })); }}><Field label="Clear revision instructions" name="instructions" type="textarea" /><div className="form-actions"><button className="btn primary" disabled={busy}><Send />Send revision request</button></div></form>}{role === 'client' && selected.status === 'For Revision' && <><div className="notice" style={{ marginTop: 18 }}>Upload the corrected pictures below and select the revision request they address, then resubmit for review.</div>{uploadForm()}<button className="btn primary" disabled={busy||!revisionReady} onClick={() => requestConfirmation('Resubmit corrected documents?', 'The responsible reviewing office will be notified to review your new document versions.', () => workflow('resubmit'))}><Send />Resubmit for review</button></>}</div></Panel></div>}{((role === 'engineering' && !engineeringHistoryView) || detailTab === 'Payments') && <div key={selected.id + '-Payments'} hidden={detailTab !== 'Payments'} className="application-detail-tab"><Panel title="Payment information" subtitle={role==='client'?'Payment is due. Follow the office instructions below, then upload proof of payment.':'Office-recorded assessments and payments. No online payment gateway is connected.'}><div className="panel-body">{(detail.payments || []).map(p => <div className="notification" key={p.id}><CreditCard /><div><strong>{money(p.amount)} <Badge>{p.status}</Badge></strong><p>{p.instructions}</p><p>Reference: {p.reference || p.payment_reference || 'Not recorded'}</p><small>{date(p.created_at)}</small></div></div>)}{!detail.payments?.length && <Empty title="Not yet assessed" description="Your assessed fees and payment instructions will appear here when available." />}{role === 'admin' && !['Draft', 'Released', 'Rejected'].includes(selected.status) && <div className="form-grid" style={{ marginTop: 22 }}><form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); void runTask(() => workflow('assess', { amount: Number(f.get('amount')), instructions: f.get('instructions') })); }}><Field label="Assessment amount (PHP)" name="amount" type="number" min={0} /><div style={{ marginTop: 14 }}><Field label="Payment instructions / assessment details" name="instructions" type="textarea" /></div><button className="btn primary" style={{ marginTop: 14 }} disabled={busy}>Save assessment</button></form><form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); void runTask(() => workflow('record_payment', { status: f.get('status'), reference: f.get('reference') })); }}><Field label="Payment status" name="status" options={['Paid', 'Payment Verified']} /><div style={{ marginTop: 14 }}><Field label="Payment reference" name="reference" /></div><button className="btn" style={{ marginTop: 14 }} disabled={busy}>Record payment</button></form></div>}{role === 'client' && selected.status === 'For Payment' && uploadForm('payment_proof')}{(detail.document_versions || []).filter(d => d.kind === 'payment_proof').map(d => <div className="document" id={`document-${d.id}`} key={d.id}><FileText /><div><strong>Proof of payment</strong><small>{d.file_name}</small></div><button className="btn small" onClick={() => void openDocument(d.id)}>Preview</button></div>)}</div></Panel></div>}{((role === 'engineering' && !engineeringHistoryView) || detailTab === 'Permit') && <div key={selected.id + '-Permit'} hidden={detailTab !== 'Permit'} className="application-detail-tab"><Panel title="Official building permit" subtitle="Final approval and official release are recorded separately."><div className="panel-body">{(detail.permits || []).map(p => <div className="document" key={p.id}><Award /><div><strong>{p.reference_number || selected.reference_number}</strong><small>Approved: {date(p.approved_at)} · Released: {date(p.released_at)}</small></div>{(p.released_at || role === 'admin') && <button className="btn" disabled={busy} onClick={() => void openDocument(p.id, true)}><Download />{p.released_at ? 'Open permit' : 'Preview'}</button>}{role === 'admin' && !p.released_at && selected.status === 'Approved' && <button className="btn primary" disabled={busy} onClick={() => requestConfirmation('Officially release permit?', 'The client will be notified and gain access to download this official PDF.', () => workflow('release', { permit_id: p.id }))}>Release permit</button>}</div>)}{!detail.permits?.length && <Empty title="Permit not yet released" description="The official permit becomes available after required evaluations, authorized approval and official release." />}{role === 'admin' && selected.status === 'Approved' && uploadForm('permit')}{role === 'admin' && profile.can_approve && !['Draft', 'Approved', 'Released', 'Rejected', 'For Mayor Review', 'Ready for Release', 'Paper Released'].includes(selected.status) && <div className="form-actions"><button className="btn danger" disabled={busy} onClick={() => requestConfirmation('Reject this application?', 'This records a final rejection. Make sure the decision has been reviewed by the authorized official.', async () => { const remarks = window.prompt('Enter the reason for rejection:'); if (!remarks?.trim()) throw new Error('A reason for rejection is required.'); await workflow('reject', { remarks }); })}>Reject application</button><button className="btn primary" disabled={busy} onClick={() => requestConfirmation('Approve this application?', 'Approval requires all required evaluations to be completed and all payment requirements to be satisfied. Your approval action will be audited.', () => workflow('approve'))}><ShieldCheck />Authorize final approval</button></div>}</div></Panel></div>}</div>;

  const newForm = <form onSubmit={event=>{event.preventDefault();return createApplicationFromData(new FormData(event.currentTarget));}}><Panel title="Applicant information" subtitle="Enter the details of the applicant or authorized representative."><div className="panel-body form-grid"><Field label="Full name" name="applicant.full_name" value={profile.full_name} /><Field label="Contact number" name="applicant.contact_number" type="tel" value={profile.contact_number} /><Field label="Email address" name="applicant.email" type="email" value={profile.email} /><Field label="Complete address" name="applicant.address" /></div></Panel><Panel title="Project information" subtitle="Provide an accurate description of the proposed construction."><div className="panel-body form-grid"><Field label="Project name" name="project.project_name" /><Field label="Project location" name="project.project_location" /><Field label="Type of construction" name="project.construction_type" /><Field label="Occupancy type" name="project.occupancy_type" /><Field label="Number of floors" name="project.floors" type="number" min={1} /><Field label="Total floor area (m²)" name="project.floor_area" type="number" min={0.01} /><Field label="Estimated project cost (PHP)" name="project.estimated_cost" type="number" min={0.01} /><Field label="Project description" name="project.description" type="textarea" full /></div></Panel><Panel title="Property information"><div className="panel-body form-grid"><Field label="Property address" name="property.address" full /><Field label="Lot number" name="property.lot_number" /><Field label="Block number" name="property.block_number" required={false} /><Field label="Other property information" name="property.other_information" type="textarea" required={false} full /></div></Panel><div className="notice">Upload your signed permit form and required supporting documents to submit directly to Engineering.</div><div className="form-actions"><button type="button" className="btn" onClick={() => setPermitType(null)}>Cancel</button><button className="btn primary" disabled={busy}><ArrowRight />Continue to documents</button></div></form>;

  const notificationsList = <div className="notifications-page"><Panel title="All notifications" subtitle="Updates about your applications and account." action={<button type="button" className="icon-button" aria-label="Close all notifications" onClick={()=>setNotificationsOpen(false)}><X size={22}/></button>}><div className="panel-body">{notifications.length ? notifications.map(note => {
    const application=apps.find(application=>application.id===note.application_id);
    const open=()=>{void markNotificationsRead([note.id]);if(application){setNotificationsOpen(false);setDetailTab('Overview');void loadDetail(application).then(()=>requestAnimationFrame(()=>document.getElementById('application-detail-start')?.scrollIntoView({block:'start'})));}};
    const message=<><span className="notification-page-icon" aria-hidden="true"><Bell size={19}/></span><div className="notification-page-copy"><strong>{note.title}</strong><p>{note.message}</p></div><time className="notification-page-date" dateTime={note.created_at}>{date(note.created_at)}</time></>;
    return <button type="button" className={`notification notification-link${!note.read_at ? ' notification-unread' : ''}`} key={note.id} disabled={busy} onClick={open}>{message}</button>;
  }) : <Empty title="No notifications yet" description="Application updates will appear here."/>}</div></Panel></div>;
  let content: ReactNode;
  if(role==='mpdc'&&page==='Reports') content=<MpdcReports applications={apps} evaluations={officeEvaluations} notifications={notifications}/>;
  else if (selected && !engineeringDetailsPopup && !mpdcEvaluationPopup && !clientDetailsPopup) content = detailContent;
  else if(role==='client'&&page==='Apply for Building Permit'&&draftFilesOwner!==profile.id)content=<div className="notice" role="status">Loading your saved application pictures...</div>;
  else if (page === 'Apply for Building Permit') content = <><Panel title="Choose a permit type" subtitle="Select the permit you would like to apply for."><div className="panel-body permit-options">{(['Building Permit','Occupancy Permit'] as const).map(type=><button type="button" key={type} className="permit-choice" onClick={()=>{setError('');setSuccess('');rememberApplicationStage(type,'requirements');setRequirementsType(type);}}><img className="permit-choice-image" src={type === 'Building Permit' ? '/assets/building-permit-card.png' : '/assets/occupancy-permit-card.png'} alt={type === 'Building Permit' ? 'House under construction' : 'Completed home ready for occupancy'} width={1536} height={1024}/><span className="permit-choice-icon" aria-hidden="true">{type==='Building Permit'?<Building2 size={28}/>:<Award size={28}/>}</span><span className="permit-choice-copy"><strong>{type}</strong><span>{type==='Building Permit'?'Apply for your construction or renovation project.':'Apply for a certificate of occupancy for your building.'}</span></span><span className="permit-choice-continue">View Requirements <ArrowRight size={16}/></span></button>)}</div></Panel>{requirementsType&&<AccessibleDialog permit labelledBy="permit-requirements-title" onClose={()=>setRequirementsType(null)}><div className="permit-modal-header"><div><h2 id="permit-requirements-title">{requirementsType} Requirements</h2><p>Review the requirements before starting your application.</p></div><button type="button" className="icon-button" aria-label="Close requirements" onClick={()=>setRequirementsType(null)}><X size={22}/></button></div><div className="permit-modal-body">{notice}<PreApplicationRequirements permitType={requirementsType} files={requirementFiles} onFileChange={chooseRequirementFile}/><div className="form-actions"><button type="button" className="btn" onClick={()=>setRequirementsType(null)}>Back</button><button type="button" className="btn primary" disabled={busy||missingRequirementFiles(requirementsType)>0} onClick={()=>{const selectedType=requirementsType;rememberApplicationStage(selectedType,'form');setRequirementsType(null);setPermitType(selectedType);}}>Start application <ArrowRight size={16}/></button></div></div></AccessibleDialog>}{permitType&&<AccessibleDialog permit labelledBy="permit-form-title" locked={busy} onClose={()=>setPermitType(null)}><div className="permit-modal-header"><div><h2 id="permit-form-title">{permitType} Application</h2><p>Complete your application details.</p></div><button type="button" className="icon-button" aria-label="Close permit form" disabled={busy} onClick={()=>setPermitType(null)}><X size={22}/></button></div><div className="permit-modal-body">{notice}{permitType==='Building Permit'?<UnifiedBuildingPermitForm draft={buildingDraft} onDraftChange={draft=>saveFormDraft('Building Permit',draft)} profile={profile} busy={busy} onSubmit={event=>{event.preventDefault();return createApplicationFromData(new FormData(event.currentTarget),true);}} onCancel={()=>setPermitType(null)}/>:<OccupancyPermitForm draft={occupancyDraft} onDraftChange={draft=>saveFormDraft('Occupancy Permit',draft)} profile={profile} busy={busy} onSubmit={event=>{event.preventDefault();return createApplicationFromData(new FormData(event.currentTarget),true);}} onCancel={()=>setPermitType(null)}/> }</div></AccessibleDialog>}</>;
  else if (page === 'Login Logs' && ['admin','engineering','mpdc'].includes(role)) content = <LoginLogs key={profile.id} userId={profile.id} allUsers={role==='admin'}/>;

  else if (role === 'client' && page === 'My Profile') content=<ClientProfile profile={profile}/>;
  else if (role === 'admin' && ['User Management','Audit Logs','Reports','Settings'].includes(page)) content = <AdminManagement reportName={adminReport} onReportChange={setAdminReport} initialRoleFilter={adminUserRole} key={profile.id+page+adminReport} page={page as 'User Management'|'Audit Logs'|'Reports'|'Settings'} profile={profile} applications={apps} busy={busy} reloadKey={adminReloadKey} onOpenApplication={application=>{setDetailTab('Overview');void loadDetail(application);}} onUpdateStaff={(target,newRole,canApprove)=>requestConfirmation('Update staff permissions?',`Change ${target.full_name || 'this user'} to ${roleNames[newRole as Role]}${newRole==='admin'&&canApprove?' with final approval permission':''}?`,async()=>{await rpc('update_staff',{target_id:target.id,new_role:newRole,approval_permission:newRole==='admin'&&canApprove});await refresh();notify('Staff permissions updated successfully.');})} onUpdateSettings={async mode=>{
 const session=await db!.auth.getSession();if(session.error||!session.data.session)throw new Error('Please sign in again.');
 const response=await fetch('/api/admin/workflow-settings',{method:'POST',headers:{Authorization:'Bearer '+session.data.session.access_token,'Content-Type':'application/json',...await adminPasswordHeaders()},body:JSON.stringify({mode})});
 const result=await response.json();if(!response.ok)throw new Error(result.error||'Unable to save workflow settings.');
 return result.warning as string|undefined;
}}/>;
  else if(role==='engineering'&&page==='Application Ready for release'){
    const ready=apps.filter(app=>app.status==='For Mayor Review');
    content=<Panel title="Application Ready for release" subtitle="Applications at the Mayor's Office. Release after review and signing are completed and the papers are available at Engineering."><div className="panel-body">{ready.length?<div className="table-wrap"><table><thead><tr><th>Application</th><th>Applicant</th><th>Status</th><th>Current office</th><th>Action</th></tr></thead><tbody>{ready.map(app=><tr key={app.id}><td>{app.reference_number}</td><td>{app.applicant?.full_name}</td><td><Badge>{app.status}</Badge></td><td>{app.current_office}</td><td><button type="button" className="btn primary" disabled={busy} onClick={()=>requestConfirmation('Release application for collection?','Confirm that Mayor?s Office review and signing are complete and the signed papers are available at the Engineering Office. The client will be notified by SMS to collect them.',async()=>{await rpc('paper_handover',{app_id:app.id,action:'return_from_mayor',remarks:'Signed application is ready for client collection at the Engineering Office.'});await refresh();notify(smsSent.current?'Application ready for release. SMS notification sent to Client.':'Application ready for release. SMS notification could not be confirmed.');})}>Release</button></td></tr>)}</tbody></table></div>:<p>No applications awaiting release from the Mayor?s Office.</p>}</div></Panel>;
  }
  else if(['admin','engineering','mpdc'].includes(role)&&page==='Revision Application') content=<Panel title="Revision Application" subtitle={role==='admin'?'Applications awaiting client corrections and resubmitted documents awaiting review.':'Applications awaiting corrected documents from the client.'}><div className="panel-body">{officeRevisions.length?<div className="table-wrap"><table><thead><tr><th>Application</th><th>Applicant</th><th>Requested by</th><th>Status</th><th>Revision comments</th><th>Action</th></tr></thead><tbody>{officeRevisions.map(revision=>{const app=apps.find(item=>item.id===revision.application_id);if(!app)return null;return <tr key={revision.id}><td>{app.reference_number}</td><td>{app.applicant?.full_name}</td><td>{revision.office==='engineering'?'Engineering Office':'MPDC'}</td><td><Badge>{app.status==='Resubmitted'?'Resubmitted':'Revision'}</Badge></td><td style={{whiteSpace:'pre-wrap'}}>{revision.instructions}</td><td><DocumentActions label={app.reference_number} busy={busy}><button type="button" className="btn small" onClick={()=>{setDetailTab('Overview');void loadDetail(app);}}>View</button>{['engineering','mpdc'].includes(role)&&revision.office===role&&app.status==='For Revision'&&<button type="button" className="btn small" onClick={()=>setConfirm({title:role==='engineering'?'Mark as Revised this Application and Pass to MPDC':"Mark as Revised this Application and Pass to Mayor's Office",description:'Confirm that the corrected application has been checked in person. The client will receive an account notification with the new office.',actionLabel:'Okay',run:async()=>{const session=await db!.auth.getSession();if(!session.data.session)throw Error('Sign in again.');const response=await fetch('/api/revisions/complete',{method:'POST',headers:{Authorization:'Bearer '+session.data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({applicationId:app.id})});const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to mark application as revised.');await refresh();setSelected(null);notify(result.message);}})}>Mark as Revised</button>}</DocumentActions></td></tr>;})}</tbody></table></div>:<p>{role==='admin'?'No revision or resubmitted applications.':'No applications awaiting revision.'}</p>}</div></Panel>;
  else if (role === 'mpdc' && page === 'Dashboard') content = <MpdcDashboard applications={apps} evaluations={officeEvaluations} busy={busy} onNavigate={navigate} onOpen={application => {setDetailTab('Overview');void loadDetail(application).catch(fail);}}/>;
  else if (role === 'mpdc' && ['Assigned Applications','Zoning & Land Use Evaluation','Reviewed Applications','Revision Requests','Search / Track'].includes(page)) content = <MpdcWorkspace key={page} page={page} applications={apps} evaluations={officeEvaluations} busy={busy} search={search} onSearch={setSearch} onOpen={(application, tab) => {setDetailTab(role==='mpdc'&&tab==='Evaluation'?'Overview':tab);void loadDetail(application).catch(fail);}}/>;
  else if(role==='mpdc'&&page==='Evaluation History') content=<MpdcEvaluationHistory applications={apps} evaluations={officeEvaluations} result={historyResult} onResult={setHistoryResult} search={search} onSearch={setSearch} busy={busy} onOpen={(application,tab)=>{setDetailTab(role==='mpdc'&&tab==='Evaluation'?'Overview':tab);void loadDetail(application).catch(fail);}}/>;
  else if(role==='engineering'&&page==='Reports') content=<EngineeringReports applications={apps} evaluations={officeEvaluations}/>;
  else if (role === 'engineering' && ['New Applications','Assigned Applications','Uploaded Documents','Technical Evaluation','Revision Requests','Evaluation History','Reports','Approved Permits'].includes(page)) content = <EngineeringWorkspace page={page} applications={apps} visibleApplications={visibleApps} evaluations={officeEvaluations} historyRecords={engineeringHistory} onComplete={application=>{
   const remarks=window.prompt('Enter the recipient and release reference for '+(application.application_number||application.reference_number)+':');
   if(remarks===null)return;
   if(remarks.trim().length<5){fail(new Error('Provide the recipient and release reference (at least 5 characters).'));return;}
   requestConfirmation('Mark application as completed?','Confirm that the signed papers have been handed to the recipient. This records the application as Paper Released.',async()=>{
    await rpc('paper_handover',{app_id:application.id,action:'release_paper',remarks:remarks.trim()});
    await refresh();
    setSelected(null);
    notify('Application completed. Physical papers released.');
   });
  }} search={search} filter={filter} busy={busy} onSearch={setSearch} onFilter={setFilter} onNavigate={navigate} onOpen={(application,tab)=>{setDetailTab(page==='Evaluation History'?'Overview':tab);void loadDetail(application).then(()=>{if(!['New Applications','Evaluation History'].includes(page))requestAnimationFrame(()=>document.getElementById('application-detail-start')?.scrollIntoView({block:'start'}));}).catch(fail);}}/>;
  else if (role === 'admin' && page === 'Dashboard') content = <AdminDashboard onReport={report=>{navigate('Reports');setAdminReport(report);}} onStatClick={openDashboardCard} applications={apps} busy={busy} onNavigate={navigate} onOpen={application=>{setDetailTab('Overview');void loadDetail(application).catch(fail);}}/>;
  else if (role === 'client' && page === 'Dashboard') content = <ClientDashboard key={profile.id} userId={profile.id} applications={apps} applicantName={profile.full_name} busy={busy} onNavigate={navigate} onViewQr={setQrApplicationId} />;
  else if (role === 'engineering' && page === 'Dashboard') content = <EngineeringDashboard onStatClick={openDashboardCard} applications={apps} evaluations={officeEvaluations} busy={busy} onNavigate={navigate} onOpen={a => { setDetailTab('Overview'); void loadDetail(a); }} />;
  else content = <>{page === 'Dashboard' && <>{(['client','admin','mpdc'].includes(role)) && <section className="eng-banner municipal-dashboard-banner" aria-label="Municipality of Magallanes"><div className="eng-banner-image" aria-hidden="true" /><div className="eng-banner-copy"><span className="eng-banner-eyebrow">YOUR BUILDING PERMIT PORTAL</span><h1>Municipality of Magallanes</h1><p>BuildTrack</p><div><MapPin size={14} />Magallanes, Agusan del Norte</div></div></section>}<div className="welcome-strip"><ShieldCheck /><div><strong>{role === 'client' ? 'Your next project starts here.' : role === 'engineering' ? 'New applications arrive here automatically.' : role === 'mpdc' ? 'A clear view of zoning and land-use reviews.' : 'One portal. Every stage of the permit process.'}</strong><p>{role === 'client' ? 'Apply online, submit your documents, and follow your building permit every step of the way.' : 'Keep applications moving with secure document review, recorded evaluations and transparent status updates.'}</p></div></div><div className={`stats ${stats.length === 6 ? 'six' : ''}`}>{stats.map(([label, count], i) => { const Icon = [Files, Clock3, Activity, MessageSquareText, CircleCheck, FileText][i]; return <button type="button" className="stat" key={label} onClick={() => openDashboardCard(String(label))} aria-label={`View ${String(label).toLowerCase()}`}><div className="stat-head">{label}<Icon /></div><div className="stat-number">{count}</div><div className="stat-foot">{i === 0 ? 'Across your applications' : 'Current application status'}</div></button>; })}</div></>}{applicationTable}{page === 'Dashboard' && role !== 'mpdc' && <div className="below-grid"><Panel title="How your application moves forward" subtitle="A transparent process from submission to release."><div className="panel-body"><div className="steps">{[[Send, 'Submit', 'Online application'], [ClipboardCheck, 'Evaluate', 'Office review'], [CreditCard, 'Assess', 'Payment details'], [Award, 'Release', 'Official permit']].map(([Icon, title, description]) => { const I = Icon as typeof Send; return <div className="step" key={String(title)}><div className="step-icon"><I /></div><strong>{String(title)}</strong><p>{String(description)}</p></div>; })}</div></div></Panel><Panel title="Before you begin"><div className="panel-body" style={{ paddingTop: 6, paddingBottom: 6 }}><div className="help-line"><FileText /><div><strong>Prepare your PDF documents</strong><p>Clear, readable files help the reviewing office evaluate your application.</p></div></div><div className="help-line"><Bell /><div><strong>Keep an eye on your notifications</strong><p>Revision requests and important application updates appear in the portal.</p></div></div></div></Panel></div>}</>;
  if ((engineeringDetailsPopup || mpdcEvaluationPopup || clientDetailsPopup) && selected && !engineeringFormId && !confirm && !preview && !documentRevisionTarget && (role!=='client'||(qrApplicationId!==selected.id&&!submissionReceipt&&!notificationsOpen))) content = <>{content}<AccessibleDialog permit className="application-details-dialog" label={`Application ${selected.reference_number}`} locked={busy} onClose={()=>setSelected(null)}><div className="permit-modal-header"><h2>Application details</h2><button type="button" className="icon-button" aria-label="Close application details" disabled={busy} onClick={()=>setSelected(null)}><X size={22}/></button></div><div className={`permit-modal-body ${clientDetailsPopup?'client-detail-popup':mpdcEvaluationPopup?'mpdc-evaluation-popup':'engineering-detail-popup'}`}>{notice}{detailContent}</div></AccessibleDialog></>;
  if ((role === 'engineering' || role === 'client' || role === 'admin' || role === 'mpdc') && selected && engineeringFormId === selected.id && !confirm && !preview) content = <>{content}<AccessibleDialog permit labelledBy="engineering-form-title" locked={busy} onClose={()=>setEngineeringFormId(null)}><div className="permit-modal-header"><div><h2 id="engineering-form-title">Application form</h2><p>{selected.reference_number}</p></div><button type="button" className="icon-button" aria-label="Close application form" disabled={busy} onClick={()=>setEngineeringFormId(null)}><X size={22}/></button></div><div className="permit-modal-body"><SavedPermitOverview application={selected} canEdit={role==='engineering'||(role==='mpdc'&&selected.mpdc_routed&&['Pending MPDC Evaluation','Under MPDC Evaluation','For Revision'].includes(selected.status))} busy={busy} onSave={async form=>runTask(()=>saveEngineeringApplicationForm(form))}/></div></AccessibleDialog></>;
  return <div className={`portal ${role === 'engineering' ? 'engineering-workspace' : ''} ${(role === 'engineering' || role === 'mpdc' || role === 'admin' || role === 'client') ? `engineering-shell ${role === 'mpdc' ? 'mpdc-shell' : role === 'admin' ? 'admin-shell' : role === 'client' ? 'client-shell' : ''}` : ''} ${(role === 'engineering' || role === 'mpdc' || role === 'admin' || role === 'client') && mobile ? 'menu-collapsed' : ''}`}><aside className={`sidebar ${mobile ? 'open' : ''}`}><>{(role === 'engineering' || role === 'mpdc' || role === 'admin' || role === 'client') ? <div className={(role === 'engineering' || role === 'mpdc' || role === 'admin') ? 'eng-brand eng-brand-inline' : 'eng-brand'}>{(role === 'client' || role === 'engineering' || role === 'mpdc' || role === 'admin') ? <img src="/assets/magallanes-logo.png" alt="Municipality of Magallanes logo" width={49} height={49} /> : <Building2 aria-hidden="true" />}<strong>BuildTrack</strong><small>Municipality of Magallanes</small></div> : <Brand />}</><div className="office-label">{roleNames[role].toUpperCase()} WORKSPACE</div><nav aria-label="Main navigation">{navigation[role].map((item, i) => { if (item === 'Notifications') return null; if (role === 'engineering' && ['Assigned Applications', 'Uploaded Documents', 'Technical Evaluation', 'Revision Requests'].includes(item)) return null; const Icon = item === 'Approved Permits' ? Award : item === 'Municipal Personnel' ? Users : item === 'Login Logs' ? ScrollText : item === 'Notifications' ? Bell : item === 'My Profile' ? UserRound : item === 'Apply for Building Permit' ? Plus : icons[i % icons.length]; return <button className={`nav-item ${(page === item && !(role === 'admin' && page === 'User Management' && adminUserRole)) || (role === 'admin' && page === 'User Management' && ({'Municipal Personnel':'municipal',Administrators:'admin'} as Record<string,string>)[item]===adminUserRole) ? 'active' : ''}`} key={item} onClick={() => navigate(item)}><Icon /><span>{role === 'engineering' && item === 'New Applications' ? 'For Evaluation' : item === 'Apply for Building Permit' ? 'New Application' : role === 'client' && item === 'My Profile' ? 'Profile' : role === 'admin' && item === 'All Applications' ? 'Permit Records' : role === 'admin' && item === 'Settings' ? 'System Settings' : role === 'mpdc' && item === 'Assigned Applications' ? 'Forwarded Applications' : role === 'mpdc' && item === 'Zoning & Land Use Evaluation' ? 'For Evaluation' : role === 'mpdc' && item === 'Revision Requests' ? 'Returned Applications' : item}</span>{item === 'Notifications' && unread > 0 && <span className="nav-count">{unread}</span>}{role === 'client' && item === 'Revision Requests' && apps.some(application => application.status === 'For Revision') && <span className="nav-count">{apps.filter(application => application.status === 'For Revision').length}</span>}{role==='engineering'&&item==='Application Ready for release'&&apps.some(app=>app.status==='For Mayor Review')&&<span className="nav-count">{apps.filter(app=>app.status==='For Mayor Review').length}</span>}{role === 'engineering' && item === 'New Applications' && apps.some(app=>needsEngineeringEvaluation(app,latestOfficeReviews.get(app.id))) && <span className="nav-count">{apps.filter(app=>needsEngineeringEvaluation(app,latestOfficeReviews.get(app.id))).length}</span>}</button>; })}</nav><SidebarAccount name={profile.full_name} role={role} label={roleNames[role]} busy={busy} onSignOut={()=>void signOut()}/><div className="sidebar-foot">Municipality of Magallanes<br />Agusan del Norte, Philippines<br /><span style={{ color: '#658398', fontSize: 9 }}>ONLINE BUILDING PERMIT MANAGEMENT SYSTEM</span></div></aside><main className="main"><header className="topbar"><button className="icon-button mobile-menu" aria-label={mobile ? 'Toggle navigation menu' : 'Open navigation menu'} aria-expanded={mobile} onClick={() => setMobile(!mobile)}>{mobile ? <X /> : <Menu />}</button>{(role === 'engineering' || role === 'mpdc' || role === 'admin' || role === 'client') ? <div className="eng-top-title"><strong>{role === 'admin' ? 'Admin Dashboard' : role === 'mpdc' ? 'MPDC Dashboard' : role === 'client' ? 'Client Dashboard' : 'Engineering Office Dashboard'}</strong><small>{role === 'admin' ? 'System Overview' : role === 'mpdc' ? 'Zoning and Land-Use Evaluation' : role === 'client' ? 'Your Building Permit Applications' : 'Technical Evaluation'}</small></div> : <div className="breadcrumb"><Building2 size={14} /> Permit portal <ChevronRight size={12} /><span>{roleNames[role]} workspace</span></div>}<div className="top-actions"><button className="icon-button" aria-label="Refresh applications" onClick={() => void refresh()}><RefreshCw size={16} /></button>{<NotificationPopover notifications={notifications as {id:string;title:string;message:string;created_at:string;read_at?:string|null;application_id?:string}[]} busy={busy} onSeeAll={()=>setNotificationsOpen(true)} onMarkAllRead={()=>void markNotificationsRead()} onOpen={note=>{void markNotificationsRead([note.id]);const application=apps.find(app=>app.id===note.application_id);if(application){void loadDetail(application).then(()=>{if(role==='client'&&note.title==='For Payment')setDetailTab('Payments');}).catch(fail);}else{setNotificationsOpen(true);}}}/>}</div></header><div className="workspace">{notice}{content}</div></main>{submissionReceipt&&role==='client'&&submissionReceipt.ownerId===profile.id&&!confirm&&!preview&&!engineeringFormId&&!permitType&&!requirementsType&&!notificationsOpen&&<AccessibleDialog className="submission-success-modal" labelledBy="submission-success-title" onClose={dismissSubmissionReceipt}><SubmissionSuccess key={`${submissionReceipt.ownerId}:${submissionReceipt.application.id}`} application={submissionReceipt.application} ownerId={profile.id} onClose={dismissSubmissionReceipt} onGoToApplications={()=>{dismissSubmissionReceipt();navigate('My Applications');}}/></AccessibleDialog>}{role==='client'&&qrApplication&&!preview&&!confirm&&<AccessibleDialog label="Application tracking QR code" onClose={()=>setQrApplicationId(null)}><div className="preview-head"><h2>Tracking QR Code</h2><button type="button" className="icon-button" aria-label="Close QR code" onClick={()=>setQrApplicationId(null)}><X/></button></div><ApplicationQr key={`${qrApplication.id}:${qrApplication.tracking_token||''}`} token={qrApplication.tracking_token} reference={qrApplication.reference_number}/></AccessibleDialog>}{notificationsOpen&&<AccessibleDialog className="notifications-modal" label="All notifications" onClose={()=>setNotificationsOpen(false)}>{notificationsList}</AccessibleDialog>}{confirm && <AccessibleDialog labelledBy="confirm-title" locked={busy} onClose={() => setConfirm(null)}><div className="empty-icon" style={{ margin: '0 0 18px' }}><ShieldCheck /></div><h2 id="confirm-title">{confirm.title}</h2><p>{confirm.description}</p>{error && <div className="notice error" role="alert" style={{marginTop:16}}>{error}</div>}<div className="form-actions"><button className="btn" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={() => void runTask(async () => { await confirm.run(); setConfirm(null); })}>{busy ? <LoaderCircle className="spin" /> : <Check />}{confirm.actionLabel||'Confirm'}</button></div></AccessibleDialog>}{documentRevisionTarget&&selected&&documentRevisionTarget.applicationId===selected.id&&documentRevisionTarget.reviewerId===profile.id&&<AccessibleDialog labelledBy="document-revision-title" onClose={()=>setDocumentRevisionTarget(null)}><DocumentRevisionForm kind={documentRevisionTarget.document.kind} fileName={documentRevisionTarget.document.file_name} onConfirm={confirmDocumentRevision} onCancel={()=>setDocumentRevisionTarget(null)}/></AccessibleDialog>}{viewedDocumentGroup&&<AccessibleDialog label={`${viewedDocumentGroup.kind} copies`} onClose={()=>setDocumentGroupKind(null)}><div className="preview-head"><div><h2>{viewedDocumentGroup.kind}</h2><p>{viewedDocumentGroup.files.length} {viewedDocumentGroup.files.length===1?'copy':'copies'} uploaded</p></div><button type="button" className="icon-button" aria-label="Close document copies" onClick={()=>setDocumentGroupKind(null)}><X/></button></div><DocumentCopyGallery files={viewedDocumentGroup.files as {id:string;file_name?:string}[]} busy={busy} onOpen={id=>{setDocumentGroupKind(null);void openDocument(id);}}/></AccessibleDialog>}{preview && <AccessibleDialog label="Document preview" preview onClose={() => setPreview(null)}><div className="preview-head"><h2>Secure document preview</h2><div style={{ display: 'flex', gap: 10 }}>{canReviseDocument&&previewDocumentId&&(detail.document_versions||[]).some(item=>item.id===previewDocumentId&&!['permit','payment_proof'].includes(item.kind))&&<button type="button" className="btn small" onClick={()=>{const document=(detail.document_versions||[]).find(item=>item.id===previewDocumentId);if(document)reviseDocument(document);}}>Revise Document</button>}<a className="btn small" href={preview} target="_blank" rel="noopener noreferrer"><Download />Open file</a><button className="icon-button" aria-label="Close preview" onClick={() => setPreview(null)}><X /></button></div></div>{isImageDocumentUrl(preview)?<div className="document-image-preview"><img src={preview} alt="Document preview"/></div>:<iframe src={preview} title="Document preview" tabIndex={-1} />}</AccessibleDialog>}</div>;
}

