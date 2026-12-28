export const ahmadName='أحمد الله الكريم بن معارف الله الكريم القاسمي';

export function sanadNarrators(text:string){
 return text.replaceAll('أحمد الله الكريم القاسمي بن معارف الله الكريم',ahmadName)
  .replace(/الشيخ (?=ذ\p{M}*ك\p{M}*ا\p{M}*ء\p{M}* الله (?:بن راغب|رَاغِب بن|راغب بن) )/gu,'الشيخ المقرئ ');
}

export const sharafName='مُحَمَّدْ شَرَفْ بن مُحَمَّدْ غَوْثْ';
export function issuingName(name:string,code='',historical=false){
 if(!historical&&name.replace(/\p{M}/gu,'').trim()==='محمد شرف بن محمد غوث')return sharafName;
 if(code==='04'&&name.replace(/\p{M}/gu,'').trim()==='عمر محمد قريشي')
  return 'عُمَر مُحَمَّد قُرَيشِي بن مُحَمَّد سِيَادَت قُرَيشِي';
 return name.trim()==='محمد شرف بن محمد غوث'?'مُحَمَّدُ شَرَفٍ بْنُ مُحَمَّدِ غَوْثٍ':name;
}

// Match the shared كلمات الإجازة opening in older copies without touching
// narrator names, student placeholders or the separate matn wording.
export function sharedIssuerPunctuation(text:string){
 return sanadNarrators(text).replace(/(فيقول راج[يى] عفو ربّه الكريم mujeez)(?=\s+لما فتح)/u,'$1:');
}

/** Only the issuing profile selects the personal Qur'an wording. */
export function issuerLicense(text:string,code:string){
 text=sharedIssuerPunctuation(text);
 if(!/^[0-9]{2}$/u.test(code)||!text.includes('عُلَمَاءِ الأَثَرِ'))return text;
 const personal=code==='03'||code==='04';
 const opening='أما بعد! فيقول العبد الفقير، المعترف بالعجز والتقصير، راجي عفو ربّه القدير mujeez:';
 const extra='أَجَبتُهُ إِلَى ذَلِكَ، وَإِن لَم أَكُن أَهلًا لِذَلِكَ، وَلَا جَدِيرًا بِسُلُوكِ تِلكَ المَسَالِكِ، ';
 const plain=text.replaceAll('ْ','');
 if(!plain.includes('واستجازني، ')||!plain.includes('mujaaz'))return text;
 const common='أما بعد! فيقول راجي عفو ربّه الكريم mujeez:';
 if(!personal&&!plain.includes(opening)&&!plain.includes(extra))return text;
 const start=personal?opening:common;
 return text.replace(/أما بعد[!:] فيقول (?:راجي عفو ربّه الكريم|العبد الفقير، المعترف بالعجز والتقصير، راجي عفو ربّه القدير) mujeez:?/u,start)
  .replace(/واستجازني، (?:أَجَب[^،]*، وَإِن[^،]*، وَلَا جَدِيرًا [^،]*، )?(?=فَأَجَز)/u,()=> 'واستجازني، '+(personal?extra:''));
}


/** Display only. Keep source offsets and frozen wording intact. */
export function inlineOpening(text:string){
 return text.replace(/أ[َ]?م[َّ]*ا\s+ب[َ]?ع[ْ]?دُ?[!:،,؛.]?\s+(?=\S)/gu,'أمَّا بعدُ، ');
}
