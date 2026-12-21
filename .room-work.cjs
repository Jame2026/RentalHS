const fs=require("fs"),write=(p,s)=>fs.writeFileSync(p,s),read=p=>fs.readFileSync(p,"utf8").replace(/\r\n/g,"\n"),edit=(p,...pairs)=>{let s=read(p);for(let [a,b] of pairs){let n=s.replace(a,b);if(n===s)console.log("unchanged",p,String(a));s=n}write(p,s)}; const back="src/backend/modules/",front="src/frontend/features/",shared="src/shared/";
edit("prisma/migrations/20261221000800_room_profile/migration.sql",['ALTER COLUMN property_id SET NOT NULL','ADD CHECK (property_id IS NOT NULL)'])
const setup=read("tests/setup/database.mjs")
write("tests/setup/.room-local.mjs",setup.slice(0,setup.indexOf('  function docker'))+`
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
`+setup.slice(setup.indexOf("    function cli"),setup.indexOf('    docker(["stop"'))+`
runPg("pg_ctl",["-D",dir+"/data","-m","fast","-w","stop"]);
if(fs.realpathSync(dir).startsWith(fs.realpathSync(process.env.TEMP)+"\\\\room-test-"))fs.rmSync(dir,{recursive:true,force:true});
}
}`)
write("tests/integration/database/.room-local.mjs",read("tests/integration/database/properties.test.mjs").replace("setup/database.mjs","setup/.room-local.mjs"))

