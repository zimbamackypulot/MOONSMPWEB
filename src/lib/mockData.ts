import type { BudgetItem, Citizen, DocketItem, InfraTicket, MailMessage, Notice } from './types';
export const citizens: Citizen[] = [
 {id:'C-1042',name:'Aria Moonvale',username:'aria_m',joined:'2025-11-02',status:'Active',role:'Builder'},
 {id:'C-1039',name:'Theo Ashford',username:'theo_a',joined:'2025-10-18',status:'Pending',role:'Explorer'},
 {id:'C-1034',name:'Luna Everhart',username:'luna_e',joined:'2025-09-27',status:'Active',role:'Merchant'},
 {id:'C-1028',name:'Jasper Wren',username:'jasperw',joined:'2025-09-12',status:'Restricted',role:'Citizen'},
 {id:'C-1021',name:'Mira Sol',username:'mira_sol',joined:'2025-08-30',status:'Active',role:'Architect'},
 {id:'C-1018',name:'Ezra Nightingale',username:'ezra_n',joined:'2025-08-14',status:'Pending',role:'Citizen'}
];
export const tickets: InfraTicket[] = [
 {id:'PW-208',title:'Repair lantern pathway',location:'East Sakura District',requester:'Aria Moonvale',priority:'High',status:'In progress',date:'Dec 18, 2026'},
 {id:'PW-207',title:'New bridge access ramp',location:'Moonlit Harbor',requester:'Theo Ashford',priority:'Medium',status:'Open',date:'Dec 16, 2026'},
 {id:'PW-205',title:'Community garden irrigation',location:'Crescent Commons',requester:'Mira Sol',priority:'Low',status:'Completed',date:'Dec 12, 2026'}
];
export const dockets: DocketItem[] = [
 {id:'SC-26-041',title:'Sakura District boundary review',petitioner:'East Sakura Council',category:'Land & property',status:'In review',filed:'Dec 19, 2026',summary:'A request to clarify shared path access and district boundaries near the eastern gardens.'},
 {id:'SC-26-039',title:'Market stall charter appeal',petitioner:'Luna Everhart',category:'Commerce',status:'Open',filed:'Dec 15, 2026',summary:'Appeal regarding the renewal terms for a community market stall charter.'},
 {id:'SC-26-032',title:'Public build safety ordinance',petitioner:'DPWH',category:'Ordinance',status:'Resolved',filed:'Dec 08, 2026',summary:'Review of safety requirements for structures open to the public.'}
];
export const notices: Notice[] = [
 {id:'EX-118',title:'Winter Solstice Gathering',category:'Community',date:'Dec 20, 2026',author:'Office of the President',body:'Citizens are warmly invited to gather at Crescent Commons for the Winter Solstice celebration on December 28. Department representatives will host an open forum.'},
 {id:'EX-117',title:'Updated civic records schedule',category:'Administration',date:'Dec 17, 2026',author:'Office of the President',body:'The annual civic records review begins January 5. Please verify your citizen profile through NSRS before the review period.'},
 {id:'EX-115',title:'Public works maintenance window',category:'Infrastructure',date:'Dec 12, 2026',author:'Office of the President',body:'Scheduled maintenance will affect the Moonlit Harbor walkway from December 23 to 24.'}
];
export const budgets: BudgetItem[] = [
 {department:'NSRS',allocation:240,spent:168,color:'#F48FB1'}, {department:'DPWH',allocation:300,spent:214,color:'#B99AFF'}, {department:'Supreme Court',allocation:160,spent:92,color:'#8CD8CC'}, {department:'President',allocation:140,spent:76,color:'#F5C675'}, {department:'DIMS',allocation:160,spent:103,color:'#89B5FF'}
];
export const mails: MailMessage[] = [
 {id:'M-901',from:'president@moonsmp.gov',to:'dims@moonsmp.gov',subject:'Solstice gathering — department coordination',body:'Hello DIMS team,\n\nPlease coordinate the department representatives for our Winter Solstice gathering at Crescent Commons on December 28. Kindly confirm your point of contact by December 24.\n\nWarm regards,\nOffice of the President',date:'Today · 9:42 AM',folder:'inbox',read:false},
 {id:'M-899',from:'dpwh@moonsmp.gov',to:'dims@moonsmp.gov',subject:'Weekly infrastructure report',body:'Good morning,\n\nAttached is our weekly update: 12 requests received, 8 completed, and 4 currently in progress. The East Sakura lantern pathway remains our highest priority.\n\nRegards,\nDPWH',date:'Yesterday · 3:18 PM',folder:'inbox',read:true},
 {id:'M-894',from:'nsrs@moonsmp.gov',to:'dims@moonsmp.gov',subject:'Citizen registry review request',body:'The latest citizen registry is ready for your review. Two new applications are awaiting verification.\n\nBest,\nNSRS',date:'Dec 19 · 11:06 AM',folder:'inbox',read:true},
 {id:'M-891',from:'court@moonsmp.gov',to:'dims@moonsmp.gov',subject:'Public ordinance archive — December',body:'The updated ordinance archive is available for publishing. Three records were amended this month.\n\nSupreme Court Registry',date:'Dec 18 · 2:34 PM',folder:'inbox',read:true},
 {id:'M-888',from:'nfs@moonsmp.gov',to:'dims@moonsmp.gov',subject:'Q1 budget proposals open',body:'The Finance Board is now accepting proposals for Q1. Please circulate this notice to all department heads. Proposals close January 8.\n\nNational Finance / Budget Board',date:'Dec 17 · 10:21 AM',folder:'inbox',read:true},
 {id:'M-881',from:'dims@moonsmp.gov',to:'president@moonsmp.gov',subject:'Re: Department contacts confirmed',body:'All five department representatives have confirmed attendance. We will share the final schedule shortly.',date:'Dec 16 · 4:10 PM',folder:'sent',read:true}
];
