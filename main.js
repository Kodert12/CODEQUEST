const {app,BrowserWindow,ipcMain}=require('electron');
const {DatabaseSync}=require('node:sqlite');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
let db,window,executing=false;
function run(program,args,cwd,input='',ms=5000){return new Promise(resolve=>{
 let p=spawn(program,args,{cwd,windowsHide:true,stdio:['pipe','pipe','pipe']}),out='',err='',done=false;
 function end(code,error){if(done)return;done=true;clearTimeout(timer);resolve({code,out,err,error})}
 const timer=setTimeout(()=>{p.kill();end(-1,'Se agotó el tiempo de ejecución.')},ms);
 p.stdout.on('data',d=>{out+=d;if(out.length>65536){p.kill();end(-1,'Demasiada salida.')}});
 p.stderr.on('data',d=>{err+=d;if(err.length>65536){p.kill();end(-1,'Demasiados mensajes.')}});
 p.on('error',e=>end(-1,e.code==='ENOENT'?'No se encontró el JDK. Instala JDK 17 o superior y agrega su carpeta bin al PATH.':e.message));p.on('close',c=>end(c));p.stdin.on('error',()=>{});p.stdin.end(input)
})}
app.whenReady().then(()=>{
 db=new DatabaseSync(path.join(app.getPath('userData'),'progreso.sqlite'));db.exec('CREATE TABLE IF NOT EXISTS progreso(id INTEGER PRIMARY KEY CHECK(id=1), contenido TEXT NOT NULL, actualizado TEXT NOT NULL)');
 ipcMain.handle('load',()=>db.prepare('SELECT contenido FROM progreso WHERE id=1').get()?.contenido||null);
 ipcMain.handle('save',(_e,v)=>{if(typeof v!=='string'||v.length>4000000)throw Error('Progreso inválido');JSON.parse(v);db.prepare("INSERT INTO progreso VALUES(1,?,datetime('now')) ON CONFLICT(id) DO UPDATE SET contenido=excluded.contenido, actualizado=excluded.actualizado").run(v);return true});
 ipcMain.handle('java',async(_e,source,cases)=>{
 if(executing||typeof source!=='string'||source.length>30000||!Array.isArray(cases)||cases.length>5||cases.some(t=>typeof t.input!=='string'||typeof t.expected!=='string'||t.input.length>2000||t.expected.length>2000))throw Error('Solicitud inválida');
 executing=true;let dir;
 try{dir=await fs.mkdtemp(path.join(os.tmpdir(),'codequest-'));await fs.writeFile(path.join(dir,'Main.java'),source,'utf8');
 let c=await run('javac',['-encoding','UTF-8','-d',dir,'Main.java'],dir);
 if(c.code!==0)return {error:c.error||'Revisa la sintaxis Java. '+c.err.slice(0,2000)};
 let rows=[];for(let t of cases){let r=await run('java',['-Xmx64m','-cp',dir,'Main'],dir,t.input);rows.push({input:t.input,expected:t.expected,actual:r.out.trim(),ok:r.code===0&&r.out.trim()===t.expected.trim(),error:r.error||r.err.slice(0,1000)})}return {rows}
 }finally{executing=false;if(dir)await fs.rm(dir,{recursive:true,force:true})}
 });
 window=new BrowserWindow({width:1200,height:820,minWidth:800,minHeight:600,webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 window.webContents.setWindowOpenHandler(()=>({action:'deny'}));window.webContents.on('will-navigate',e=>e.preventDefault());window.loadFile('CodeQuest.html');
});app.on('window-all-closed',()=>app.quit());
