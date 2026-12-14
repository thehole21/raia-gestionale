import type {WorkRow} from './data';
export const isWorkToFollow=(row:Pick<WorkRow,'billingState'>):boolean=>row.billingState!=='billed';
