import { writable } from 'svelte/store';
import { budgets, citizens, dockets, mails, notices, tickets } from './mockData';
import { synced as persisted } from './sync';
import type { Inquiry, BudgetItem, Citizen, DocketItem, DepartmentRole, InfraTicket, MailMessage, Notice } from './types';
export const showLanding = writable(typeof sessionStorage==='undefined'||sessionStorage.getItem('moon-entered')!=='1');
export function enterPortal(view='home'){try{sessionStorage.setItem('moon-entered','1')}catch{}activeView.set(view);showLanding.set(false);window.scrollTo(0,0)}
export function openLanding(){try{sessionStorage.removeItem('moon-entered')}catch{}showLanding.set(true)}
export const activeView = writable('home'); export const isMobileMenuOpen = writable(false); export const currentMailRole = writable<DepartmentRole>('dims'); export const toasts = writable<{id:number;message:string;kind:'success'|'error'}[]>([]);
export function toast(message: string, kind:'success'|'error'='success') { const id=Date.now(); toasts.update(v=>[...v,{id,message,kind}]); setTimeout(()=>toasts.update(v=>v.filter(t=>t.id!==id)),3200); }
const sampleInquiries: Inquiry[] = [
 { id:'INQ-1001', name:'Mira Sol', contact:'mira_sol (Minecraft)', department:'nsrs', subject:'How do I verify my citizen account?', message:'I applied last week and my status is still pending. What else do I need to do?', status:'New', createdAt:new Date(Date.now()-3600e3*5).toISOString(), response:'' },
 { id:'INQ-1000', name:'Ezra Nightingale', contact:'ezra@example.com', department:'dpwh', subject:'Road repair near Crescent Commons', message:'The path north of the commons is broken. Who should I submit this to?', status:'Resolved', createdAt:new Date(Date.now()-86400e3*3).toISOString(), response:'Thanks Ezra — please file it under Public works > Submit request. We have also logged it as PW-209.' }
];
export const inquiryStore = persisted<Inquiry[]>('inquiries', sampleInquiries);
export function submitInquiry(i:{name:string;contact:string;department:DepartmentRole;subject:string;message:string}){
  const id=`INQ-${Math.floor(2000+Math.random()*7999)}`, now=new Date().toISOString();
  inquiryStore.update(v=>[{...i,id,status:'New',createdAt:now,response:''},...v]);
  mailStore.update(v=>[{id:`M-${Date.now()}`,from:'inquiries@moonsmp.gov',to:`${i.department}@moonsmp.gov`,subject:`[${id}] ${i.subject}`,body:`Website inquiry from ${i.name} (${i.contact})\n\n${i.message}`,date:`Today · ${new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}`,folder:'inbox',read:false},...v]);
  return id;
}
export const citizenStore = persisted<Citizen[]>('citizens',citizens); export const ticketStore = persisted<InfraTicket[]>('tickets',tickets); export const docketStore = persisted<DocketItem[]>('dockets',dockets); export const noticeStore = persisted<Notice[]>('notices',notices); export const budgetStore = persisted<BudgetItem[]>('budgets',budgets); export const mailStore = persisted<MailMessage[]>('mails',mails);
