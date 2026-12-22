import { context as requestContext } from '../compat/context';
import {isAppAdmin} from '../lib/admin';
import { z } from 'zod';
import { createEndpoint, ZiteError } from 'zitejs/backend';
import { zite } from 'zitejs/db';

export default createEndpoint({
  description: "Deletes one of the signed-in shaykh's certificates",
  authenticated: true,
  inputSchema: z.object({ id: z.string(), registrationNumber: z.string().min(1).optional() }),
  outputSchema: z.object({ success: z.boolean() }),
  execute: async ({ input, context }) => {
    if (input.registrationNumber !== undefined) {
      if (!(await isAppAdmin(context.user.email))) throw new Error('Admin required');
      const selected=await zite.certificates.findOne({id:input.id});
      if(!selected||selected.registrationNumber!==input.registrationNumber)throw Error('Registration number changed');
      const {data:issued,error:readError}=await requestContext().client.from('certificates').select('registration_number').eq('id',input.id).single();
      if(readError||!issued)throw Error('Certificate unavailable');
      const { data, error } = await requestContext().client.rpc('admin_delete_final_certificate', { p_certificate_id: input.id, p_registration_number: issued.registration_number });
      if (error) throw new Error(error.message);
      if (data !== true) throw new Error('Certificate was not deleted');
      return { success: true };
    }
    const c = await zite.certificates.findOne({ id: input.id });
    const s = c?.shaykh;
    const mine = Array.isArray(s) ? s.includes(context.user.id) : s === context.user.id;
    if (!c || (!mine&&!(await isAppAdmin(context.user.email)))) throw new ZiteError({ code: 'NOT_FOUND', message: 'Not found', userFacingMessage: 'الشهادة غير موجودة' });
    await zite.certificates.delete({ id: input.id });
    const {records:snapshots}=await zite.certificateSnapshots.findAll({filters:{certificateId:input.id},limit:100});
    for(const snapshot of snapshots){if(snapshot.ownerId=== (Array.isArray(c.shaykh)?c.shaykh[0]:c.shaykh))await zite.certificateSnapshots.delete({id:snapshot.id});}
    return { success: true };
  },
});
