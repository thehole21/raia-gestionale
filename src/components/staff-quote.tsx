'use client';
import type {Store} from '@/lib/data';
import {useAccess} from './access';
import {Estimator} from './estimator';

export function StaffQuote(props:{db:Store;canSubmit:boolean;onCreated:()=>void}){
 const {profile,demo}=useAccess();
 return <Estimator staff={{...props,admin:profile.role==='admin',demo}}/>;
}
