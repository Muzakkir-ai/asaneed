import 'server-only';

const repository='Muzakkir-ai/fonts';
export function repositoryHeaders(repo:string,raw=false):Record<string,string>{
 const token=process.env.FONTS_GITHUB_TOKEN?.trim();
 return {Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json',
  ...(token&&repo.toLowerCase()===repository.toLowerCase()?{Authorization:'Bearer '+token}:{})};
}
export function fontFile(revision:string,path:string){
 const headers=repositoryHeaders(repository,true);
 const url=headers.Authorization
  ?'https://api.github.com/repos/'+repository+'/contents/'+path+'?ref='+revision
  :'https://cdn.jsdelivr.net/gh/'+repository+'@'+revision+'/'+path;
 return fetch(url,{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(16000)});
}
