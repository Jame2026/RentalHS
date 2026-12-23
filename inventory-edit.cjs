const fs=require('fs'),read=f=>fs.readFileSync(f,'utf8').replaceAll('\r\n','\n'),write=(f,s)=>fs.writeFileSync(f,s), edit=(f,...pairs)=>{let s=read(f);for(let [a,b] of pairs){let n=s.replace(a,b);if(n===s)throw Error(f+' '+a);s=n}write(f,s)},ui='src/frontend/features/inventory/',c=ui+'components/',back='src/backend/modules/inventory/',schema='src/shared/schemas/inventory.schema.ts',test='tests/integration/database/inventory.test.mjs';
edit(back+'index.ts',[/  const \[list, summary, categories, properties, locations, suppliers\] =[\s\S]*?      listCategories\(prisma\),/,`const [list,summary,options]=await Promise.all([listInventory(prisma,scope,query),inventorySummary(prisma,scope),inventoryOptions(scope)]);
return {...list,summary,...options,canSeeExpenses:scope.expenses.length>0,demo:false};
}

async function inventoryOptions(scope:InventoryScope){
const [categories,properties,locations,suppliers]=await Promise.all([listCategories(prisma),`],['    ...list,\n    suggestions:', '    suggestions:'],['    summary,\n    categories,','    categories,'],[/    canSeeExpenses: scope.expenses.length > 0,\n    demo: false,\n  };\n}/,`};
}

export async function getInventoryOptions(){
if(application.demo)return {list:{managed:[],categories:[]},assetManaged:[],assetRooms:[]};
const actor=await requireAuth();
const scope=scopeOf(actor);
if(!scope.managed.length)throw new AppError("FORBIDDEN");
const {managed,categories,suggestions}=await inventoryOptions(scope);
const editable=new Set(permittedProperties(actor,"properties:update"));
const assetManaged=managed.filter(p=>editable.has(p.id));
const assetRooms=await listAssetRoomOptions(prisma,assetManaged.map(p=>p.id));
return {list:{managed,categories,suggestions},assetManaged,assetRooms};
}`],['list, assetManaged: [], assetRooms: []','list, assetRooms: []'],['    assetManaged: list.managed.filter((p) => editable.has(p.id)),\n',''])
edit("src/backend/server/view-routes.ts",['import { getInventoryView }','import { getInventoryOptions,getInventoryView }'],['  router.get(\n    "/v1/inventory-view",','  router.get("/v1/inventory-options",read(z.strictObject({}),getInventoryOptions));\n  router.get(\n    "/v1/inventory-view",'])
const page='src/app/[locale]/(dashboard)/settings/inventory/page.tsx';
edit(page,['import { readApi }','import { getTranslations } from "next-intl/server";import {Alert} from "@/frontend/components/ui/Alert";import { ApiReadError,readApi }'],['readApi<InventoryOptions>("inventory-view")','readApi<InventoryOptions>("inventory-options").catch((error:unknown)=>{if(error instanceof ApiReadError&&error.code==="FORBIDDEN")return null;throw error})'],['  const kind =','  if(!options){const t=await getTranslations();return <Alert>{t("invDenied")}</Alert>} const kind ='],[/options=\{\{[\s\S]*?\}\}/,'options={options}'])
write('docs/API.md',read('docs/API.md')+'\nGET `/api/v1/inventory-options` returns managed properties, categories, supplier and location suggestions, and permitted asset destinations for the inventory settings page.\n')
