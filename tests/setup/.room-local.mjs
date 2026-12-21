import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";

export async function withTestDatabase(verifyFresh, run) {
  const password = randomBytes(24).toString("hex");

const bin="D:/Program Files/PostgreSQL/19/bin/";
const fs=await import("node:fs");
const dir=fs.mkdtempSync(process.env.TEMP+"/room-test-");
const port=String(51000+Math.floor(Math.random()*12000));
const runPg=(name,args,input)=>execFileSync(bin+name+".exe",args,{windowsHide:true,encoding:"utf8",input,env:{...process.env,PGPASSWORD:password}});
fs.writeFileSync(dir+"/pw",password);
runPg("initdb",["-D",dir+"/data","-U","postgres","--pwfile="+dir+"/pw","-A","scram-sha-256","-E","UTF8","--locale=C"]);
fs.unlinkSync(dir+"/pw");
runPg("pg_ctl",["-D",dir+"/data","-l",dir+"/log","-o","-h 127.0.0.1 -p "+port,"-w","start"]);
try{
const url="postgresql://postgres:"+password+"@127.0.0.1:"+port+"/";
const sql=input=>runPg("psql",["-h","127.0.0.1","-p",port,"-U","postgres","-X","-v","ON_ERROR_STOP=1"],input);
    function cli(database, ...args) {
      execFileSync(
        process.execPath,
        ["node_modules/prisma/build/index.js", ...args],
        {
          stdio: "inherit",
          windowsHide: true,
          env: { ...process.env, DATABASE_URL: url + database },
        },
      );
    }
    sql("CREATE DATABASE fresh;");
    cli("fresh", "migrate", "deploy");
    cli("fresh", "migrate", "status");
    cli("fresh", "db", "seed");
    const fresh = new PrismaClient({ datasourceUrl: url + "fresh" });
    try {
      await verifyFresh(fresh, url + "fresh");
    } finally {
      await fresh.$disconnect();
    }
    const baseline = "20261218000100_baseline";
    sql(
      readFileSync("prisma/migrations/" + baseline + "/migration.sql", "utf8"),
    );
    sql(`INSERT INTO "Rental" (id,unit,tenant,rent,"createdAt") VALUES
 ('old1','A','Dara',250,'2026-01-31 18:00:00'),
 ('old2','B','',180,'2026-01-01'),
 ('old3','C','Dara',280,'2026-01-10');`);
    cli("postgres", "migrate", "resolve", "--applied", baseline);
    cli("postgres", "migrate", "deploy");
    cli(
      "postgres",
      "migrate",
      "diff",
      "--from-schema-datasource",
      "prisma/schema.prisma",
      "--to-schema-datamodel",
      "prisma/schema.prisma",
      "--exit-code",
    );
    cli("postgres", "db", "seed");
    cli("postgres", "db", "seed");
    const db = new PrismaClient({ datasourceUrl: url + "postgres" });
    try {
      await run(db);
    } finally {
      await db.$disconnect();
    }
  } finally {

runPg("pg_ctl",["-D",dir+"/data","-m","fast","-w","stop"]);
if(fs.realpathSync(dir).startsWith(fs.realpathSync(process.env.TEMP)+"\\room-test-"))fs.rmSync(dir,{recursive:true,force:true});
}
}