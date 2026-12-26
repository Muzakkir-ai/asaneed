import {z} from 'zod';

const image=z.string().max(40000).regex(/^UklGR[A-Za-z0-9+/]+=*$/);
export const marksSchema=z.object({name:image,line:image,signature:image,stamp:image,long:z.boolean()});
export type GuestMarks=z.infer<typeof marksSchema>;

// Resolve only the authenticated certificate's issuer. Freeze the result at issuance.
export function guestMarks(id?:string):GuestMarks|undefined{
 if(!id||!process.env.PRIVATE_GUEST_MARKS_V1)return;
 const data=JSON.parse(process.env.PRIVATE_GUEST_MARKS_V1);
 if(!Object.hasOwn(data,id)||id==='stamp')return;
 return marksSchema.parse({...data[id],stamp:data.stamp});
}
