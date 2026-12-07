'use client';
type Row=Record<string,any>;
export default function ClientProfile({profile}:{profile:Row}){
 const values=[['Full name',profile.full_name||'Not provided'],['Contact number',profile.contact_number||'Not provided'],['Username',profile.username||'Not set'],['Account role','Client'],['Member since',profile.created_at?new Date(profile.created_at).toLocaleDateString('en-PH',{timeZone:'Asia/Manila',month:'long',day:'numeric',year:'numeric'}):'Not available']];
 return <section className="panel client-profile-readonly"><div className="panel-head"><div><h2>Personal information</h2><p>View your account details.</p></div></div><div className="panel-body"><div className="client-profile-summary"><div className="avatar">{String(profile.full_name||'U').split(' ').filter(Boolean).map(name=>name[0]).slice(0,2).join('').toUpperCase()}</div><div><h2>{profile.full_name}</h2><p>Client account</p></div></div><dl className="form-grid">{values.map(([label,value])=><div className="field" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div></section>;
}
