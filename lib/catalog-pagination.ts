const CATALOG_PAGE_SIZE=100;

export type CatalogPageSelection=number|'all';

export function getCatalogPage(total:number,requestedPage:CatalogPageSelection){
 const pageCount=Math.max(1,Math.ceil(total/CATALOG_PAGE_SIZE));
 if(requestedPage==='all')return {page:requestedPage,pageCount,start:0,end:total,total};
 const page=Math.max(1,Math.min(requestedPage,pageCount));
 const start=(page-1)*CATALOG_PAGE_SIZE;
 const end=Math.min(start+CATALOG_PAGE_SIZE,total);
 return {page,pageCount,start,end,total};
}

export type CatalogPage=ReturnType<typeof getCatalogPage>;
