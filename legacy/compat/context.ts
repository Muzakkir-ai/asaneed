import {AsyncLocalStorage} from 'node:async_hooks';
import type {SupabaseClient} from '@supabase/supabase-js';
export type User={id:string;name:string;email:string;firstName?:string;lastName?:string;image:string|null;role?:string;canIssue?:boolean};
export type WorkspaceScope={accountId:string;authUserId:string;name:string;role:string;issuerIds:string[];certificateAccess?:'recipient'|'assigned-or-recipient';inspection:boolean;readOnly:boolean;system:boolean};
export type Context={actorAuthUserId?:string;client:SupabaseClient;user:User;account:{id:string;role:string;active:boolean;can_issue?:boolean};scope?:WorkspaceScope;cache?:Map<string,Promise<any>>;certificateListIds?:string[]};
export const requestContext=new AsyncLocalStorage<Context>();
export function context(){const value=requestContext.getStore();if(!value)throw Error('Request context required');return value;}
