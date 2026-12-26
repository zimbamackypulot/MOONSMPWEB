import { synced } from './sync';
export interface Officer { id: string; name: string; title: string; group: string; photo: string }
// Photos live in /public/officers (served at /officers/<file>). Add an entry here for each new officer.
const defaults: Officer[] = [
 { id:'rojie', name:'Rojie Ablola', title:'President', group:'Executive', photo:'/officers/rojie-ablola.jpg' },
 { id:'jeffrey', name:'Jeffrey Jariol', title:'Vice President', group:'Executive', photo:'/officers/jeffrey-jariol.jpg' },
 { id:'justice6', name:'Kiel Apolinario', title:'Associate Justice', group:'Supreme Court', photo:'/officers/6.jpg' },
 { id:'dave', name:'John Dave Valencia', title:'Senior Associate Justice', group:'Supreme Court', photo:'/officers/john-dave-valencia.jpg' },
 { id:'philip', name:'Philip Pradas', title:'2nd Associate Justice', group:'Supreme Court', photo:'/officers/philip-pradas.jpg' },
 { id:'keizsha', name:'Keizsha Reign Navarro Cruz', title:'3rd Associate Justice', group:'Supreme Court', photo:'/officers/keizsha-cruz.jpg' }
];
export const officerGroups = ['Executive','Supreme Court'];
// Persisted so officers added by an Admin survive reloads (cleared by "Reset demo data").
export const officerStore = synced<Officer[]>('officers', defaults);
export function addOfficer(o: Omit<Officer,'id'>) { officerStore.update(v => [...v, { ...o, id: `o-${Date.now().toString(36)}` }]); }
export function removeOfficer(id: string) { officerStore.update(v => v.filter(o => o.id !== id)); }
