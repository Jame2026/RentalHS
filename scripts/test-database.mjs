import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import {setTimeout as delay} from "node:timers/promises";
import {PrismaClient} from "@prisma/client";
import {createRentalStore} from "../src/backend/database/rentals.ts";

const password=randomBytes(24).toString("hex");
function docker(args,options={}){
 return execFileSync("docker",args,{encoding:"utf8",windowsHide:true,...options}).trim();
}
const container=docker(["run","--rm","-d","--tmpfs","/var/lib/postgresql/data",
 "-p","127.0.0.1::5432","-e","POSTGRES_PASSWORD","postgres:16-alpine"],
 {env:{...process.env,POSTGRES_PASSWORD:password}});
try{
 const port=docker(["port",container,"5432/tcp"]).split(":").at(-1);
 const url="postgresql://postgres:"+password+"@127.0.0.1:"+port+"/";
 const sql=(input)=>docker(["exec","-i",container,"psql","-X","-v","ON_ERROR_STOP=1","-U","postgres"],{input});
 for(let i=0;i<60;i++){
 try{docker(["exec",container,"pg_isready","-U","postgres","-h","127.0.0.1"]);break}
 catch(error){if(i===59)throw error;await delay(500)}
 }
 function cli(database,...args){
 execFileSync(process.execPath,["node_modules/prisma/build/index.js",...args],{stdio:"inherit",windowsHide:true,
 env:{...process.env,DATABASE_URL:url+database}});
 }
 sql("CREATE DATABASE fresh;");
 cli("fresh","migrate","deploy");
 const baseline="20261218000100_baseline";
 sql(readFileSync("prisma/migrations/"+baseline+"/migration.sql","utf8"));
 sql(`INSERT INTO "Rental" (id,unit,tenant,rent,"createdAt") VALUES
 ('old1','A','Dara',250,'2026-01-31 18:00:00'),
 ('old2','B','',180,'2026-01-01'),
 ('old3','C','Dara',280,'2026-01-10');`);
 cli("postgres","migrate","resolve","--applied",baseline);
 cli("postgres","migrate","deploy");
 cli("postgres","migrate","diff","--from-schema-datasource","prisma/schema.prisma","--to-schema-datamodel","prisma/schema.prisma","--exit-code");
 cli("postgres","db","seed");
 cli("postgres","db","seed");
 const db=new PrismaClient({datasourceUrl:url+"postgres"});
 try{
 const tables=await db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations'`;
 assert.equal(tables.length,34);
 assert.equal(await db.userRole.count(),1);
 assert.equal(await db.rolePermission.count(),4);
 assert.equal(await db.setting.count(),3);
 assert.equal(await db.tenant.count(),2);
 const scope={propertyId:"default",ownerId:"default-owner",floorId:"default-floor"};
 const store=createRentalStore(db,scope);
 assert.deepEqual(await store.list(),[
 {id:"old1",unit:"A",tenant:"Dara",rent:250},
 {id:"old2",unit:"B",tenant:"",rent:180},
 {id:"old3",unit:"C",tenant:"Dara",rent:280}]);
 const original=await db.contract.findFirstOrThrow({where:{roomId:"old1"}});
 assert.equal(original.startDate.toISOString().slice(0,10),"2026-02-01");
 assert.deepEqual(await createRentalStore(db,{...scope,ownerId:"other"}).list(),[]);
 const room=await store.create({unit:"D",tenant:"Lin",rent:350});
 assert.equal((await store.find(room.id)).tenant,"Lin");
 const update=(id,previous,tenant)=>store.changeTenant({where:{id,tenant:previous},data:{tenant}});
 assert.equal(await update("old1","Dara","Dara S"),1);
 assert.equal(await update("old1","Dara","stale"),0);
 assert.equal((await store.find("old3")).tenant,"Dara");
 assert.equal(await update("old1","Dara S",""),1);
 assert.equal((await store.find("old1")).tenant,"");
 assert.equal((await db.contract.findUniqueOrThrow({where:{id:original.id}})).status,"terminated");
 const results=await Promise.all([update("old2","","A"),update("old2","","B")]);
 assert.deepEqual(results.sort(),[0,1]);
 assert.equal(await db.contract.count({where:{roomId:"old2",status:"active"}}),1);
 const meter=await db.meter.create({data:{roomId:room.id,serial:"M1",utility:"water"}});
 const date=new Date("2026-03-01T00:00:00Z");
 const reading={meterId:meter.id,readingDate:date,value:"100.25"};
 await db.meterReading.create({data:reading});
 await assert.rejects(db.meterReading.create({data:reading}),{code:"P2002"});
 const contract=await db.contract.findFirstOrThrow({where:{roomId:"old3"}});
 const signer=await db.contractTenant.findFirstOrThrow({where:{contractId:contract.id}});
 await db.contractTenant.create({data:{contract:{connect:{id:contract.id}},tenant:{create:{name:"Co-tenant"}}}});
 assert.equal(await update("old3","Dara",""),0);
 const invoice=await db.invoice.create({data:{contractId:contract.id,number:"I1",issueDate:date,dueDate:date,total:"280.00",items:{create:{description:"Rent",unitPrice:"280.00"}}}});
 for(const [reference,amount] of [["p1","150.25"],["p2","129.75"]]){
 await db.payment.create({data:{tenantId:signer.tenantId,reference,amount,status:"paid",paidAt:date,
 allocations:{create:{invoiceId:invoice.id,amount}},receipt:{create:{number:"receipt-"+reference}}}});
 }
 const billed=await db.invoice.findUniqueOrThrow({where:{id:invoice.id},include:{items:true,allocations:{include:{payment:{include:{receipt:true}}}}}});
 assert.equal(billed.items.length,1);
 assert.equal(billed.allocations.length,2);
 assert.ok(billed.allocations.every(a=>a.payment.receipt));
 assert.ok(billed.allocations[0].amount.add(billed.allocations[1].amount).equals(billed.total));
 console.log("Migrations, 34 tables, repeat seeds, room concurrency, joint contracts, meters, invoice items, allocations and receipts passed");
 }finally{await db.$disconnect()}
}finally{
 docker(["stop","-t","2",container]);
}
