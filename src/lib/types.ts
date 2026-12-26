export type CitizenStatus = 'Active' | 'Pending' | 'Restricted';
export interface Citizen { id: string; name: string; username: string; joined: string; status: CitizenStatus; role: string }
export interface InfraTicket { id: string; title: string; location: string; requester: string; priority: 'Low'|'Medium'|'High'; status: 'Open'|'In progress'|'Completed'; date: string }
export interface DocketItem { id: string; title: string; petitioner: string; category: string; status: 'Open'|'In review'|'Resolved'; filed: string; summary: string }
export interface Notice { id: string; title: string; category: string; date: string; body: string; author: string }
export interface BudgetItem { department: string; allocation: number; spent: number; color: string }
export interface MailMessage { id: string; from: string; to: string; subject: string; body: string; date: string; folder: 'inbox'|'sent'|'drafts'; read: boolean }
export interface Inquiry { id: string; name: string; contact: string; department: DepartmentRole; subject: string; message: string; status: 'New'|'In progress'|'Resolved'; createdAt: string; response: string }
export type DepartmentRole = 'dims'|'dpwh'|'nsrs'|'court'|'president'|'nfs';
