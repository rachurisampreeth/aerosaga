import {cp,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
await mkdir(root+'public/cesium',{recursive:true});
for(const folder of ['Assets','ThirdParty','Widgets','Workers']) await cp(root+'node_modules/cesium/Build/Cesium/'+folder,root+'public/cesium/'+folder,{recursive:true});
